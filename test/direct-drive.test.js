const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Readable } = require("node:stream");
process.env.GDRIVE_REMOTE = "mockdirect";
const drive = require("../app/helpers/direct-drive");
const file = "https://cdn.udemycdn.com/sample.mp4?secret";
const lecture = (id, extra = {}) => ({
	id,
	_class: "lecture",
	title: "Example",
	asset: { asset_type: "Video", download_urls: { Video: [{ file }] }, ...extra },
});
test("only official direct MP4s, no expiring URLs in inventory", () => {
	const items = drive.inventory(11, [
		lecture(1),
		lecture(2, { media_license_token: "protected" }),
		lecture(3, { download_urls: null }),
		lecture(4, { is_downloadable: false }),
		lecture(5, { download_urls: { Video: [{ file: "https://invalid.example/test.mp4" }] } }),
	]);
	assert.deepEqual(
		items.map((e) => e.row.available),
		[true, false, false, false, false]
	);
	assert.ok(!JSON.stringify(items.map((e) => e.row)).includes("secret"));
});
test(
	"verified pipe, replay, interruption, wrong content and conflicts",
	{ skip: require("node:child_process").spawnSync("rclone", ["version"]).status !== 0 },
	async (t) => {
		const cloud = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "direct-test-"));
		t.after(() => fs.rmSync(cloud, { force: true, recursive: true }));
		process.env.RCLONE_CONFIG = path.join(cloud, "test.conf");
		process.env.RCLONE_CONFIG_MOCKDIRECT_TYPE = "alias";
		process.env.RCLONE_CONFIG_MOCKDIRECT_REMOTE = cloud;
		const row = drive.inventory(11, [lecture(1)])[0].row;
		const send = (data, size = data.length, kind = "video") =>
			drive.transfer(row, file, kind, undefined, async () => {
				const stream = Readable.from([data.subarray(0, 6), data.subarray(6)]);
				stream.headers = { "content-length": size, "content-type": "video/mp4" };
				stream.statusCode = 200;
				return stream;
			});
		const data = Buffer.from("0000ftypisom-example");
		row.asset = 15;
		row.filename = "samples.csv";
		await assert.rejects(send(data, 100));
		await assert.rejects(send(Buffer.from("<html>bad login</html>")));
		assert.equal((await send(data)).size, data.length);
		await send(data);
		await assert.rejects(send(Buffer.from("0000ftypnot-the-same")));
		const dir = path.join(cloud, "Udemy/Courses/C11/S0/L1");
		assert.deepEqual(fs.readdirSync(dir), ["video.mp4"]);
		assert.deepEqual(fs.readFileSync(path.join(dir, "video.mp4")), data);
		const resource = await send(Buffer.from("x,y\n1,2"), undefined, "resource");
		assert.equal(resource.name, "samples.csv");
		assert.equal(fs.readFileSync(path.join(dir, resource.name), "utf8"), "x,y\n1,2");
		await send(Buffer.from("WEBVTT\n\n00:01.000 --> 00:02.000\nhello\n"), undefined, "caption");
	}
);
test("time ranges include overlapping cues, exclude adjacent cues", () => {
	const { cues } = require("../study");
	const vtt = "WEBVTT\n\n00:01.000 --> 00:02.000\nhello\n\n2\n00:00:02.000 --> 00:00:06.000 align:start\n<b>Ví dụ</b>\nML\n";
	assert.deepEqual(cues(vtt, 2, 3), [{ from: "00:00:02.000", to: "00:00:06.000", text: "Ví dụ ML" }]);
});
test("direct mode reads curriculum metadata without requesting streaming playlists", async () => {
	const Service = require("../app/core/services/udemy.service");
	const requests = [];
	const api = new Service("www", 3000, async (url) => {
		requests.push(url);
		return { count: 1, results: [lecture(5)] };
	});
	const data = await api.fetchCourseContent(4, "direct");
	assert.equal(requests.length, 1);
	assert.match(requests[0], /download_urls/);
	assert.match(requests[0], /stream_urls,media_sources/);
	assert.equal(drive.inventory(4, data.results)[0].video, file);
});
test("batch matches only the named course, skips protected items, resumes verified items and continues after failures", async () => {
	const { batch } = require("../app/helpers/course-batch");
	const title = "Example course";
	const service = {
		fetchSearchCourses: async () => ({
			results: [
				{ id: 11, title },
				{ id: 22, title: "Unrelated" },
			],
		}),
		fetchCourseContent: async (course) => {
			assert.equal(course, "11");
			return {
				results: [
					lecture(1),
					lecture(2, { is_encrypted: true }),
					lecture(3),
					lecture(4, { captions: [{ url: "https://cdn.udemycdn.com/vi.vtt", locale_id: "vi" }] }),
				],
			};
		},
	};
	const transfers = [];
	const api = {
		...drive,
		prepareNames: () => {},
		save: () => {},
		previous: () => null,
		verifiedVideo: async (row) => (row.lesson === "1" ? { size: 2 } : null),
		transfer: async (row, url, kind) => {
			transfers.push([row.lesson, kind]);
			if (row.lesson === "3") throw Error();
			return { size: 5 };
		},
	};
	const report = await batch(service, false, () => {}, api, title);
	assert.deepEqual(transfers, [
		["3", "video"],
		["3", "video"],
		["4", "video"],
		["4", "caption"],
	]);
	assert.deepEqual([report.done, report.skipped, report.failed, report.captions, report.bytes], [2, 1, 1, 1, 7]);
	assert.equal(report.state, "partial");
});
test("course query passes numeric page size and retries via recent courses on HTTP 500", async () => {
	const Service = require("../app/core/services/udemy.service");
	const { batch } = require("../app/helpers/course-batch");
	const title = "Example course";
	const requests = [];
	const service = new Service("team", 30000, async (url) => {
		const u = new URL(url);
		requests.push(u);
		if (u.searchParams.has("search")) throw Object.assign(Error(), { response: { status: 500 } });
		if (u.pathname.includes("subscribed-courses")) return { results: [{ id: 101, title }] };
		return { count: 1, results: [lecture(1, { is_encrypted: true })] };
	});
	const result = await batch(service, false, () => {}, { ...drive, prepareNames: () => {}, save: () => {} }, title);
	assert.equal(requests[0].searchParams.get("page_size"), "100");
	assert.equal(requests[0].searchParams.get("search"), title);
	assert.equal(result.course, "101");
	assert.equal(result.skipped, 1);
});

test("MP4 quality selection works with either Udemy media field", () => {
	const sources = ["360", "720"].map((label) => ({ type: "video/mp4", label, src: file }));
	for (const asset of [{ media_sources: sources }, { stream_urls: { Video: sources } }]) {
		const item = lecture(1, { download_urls: null, ...asset });
		assert.equal(drive.inventory(12, [item])[0].row.quality, "720");
	}
});
