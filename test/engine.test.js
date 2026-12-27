"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
	os = require("node:os"),
	path = require("node:path");
const { Queue } = require("../engine/queue");
const { execute } = require("../engine/runner");
const drive = require("../app/helpers/direct-drive");
function setup(t) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "udeler-queue-"));
	const q = new Queue(root);
	t.after(() => {
		q.close();
		fs.rmSync(root, { recursive: true, force: true });
	});
	return { root, q, add: (course, delay) => q.add("download", course, "example", "mock", delay) };
}
test("delayed and duplicate jobs survive reopening, paused queue stays paused, one worker per job", (t) => {
	const { root, q, add } = setup(t);
	const deferred = add("11", 60000);
	const first = add("12");
	assert.equal(add("12").id, first.id);
	assert.equal(q.next().id, first.id);
	q.pause(true);
	const worker = new Queue(root);
	try {
		assert.equal(worker.next(), undefined);
		assert.equal(worker.claim(first.id), undefined);
		worker.resume();
		assert.equal(q.claim(first.id).id, first.id);
		assert.equal(worker.claim(first.id), undefined);
		assert.equal(q.cancel(first.id), 0);
		worker.recover();
		assert.equal(worker.claim(first.id).attempts, 2);
		worker.finish(first.id, "verified");
		assert.equal(q.next(), undefined);
		assert.equal(q.next(Date.now() + 65000).id, deferred.id);
		assert.equal(q.cancel(deferred.id), 1);
	} finally {
		worker.close();
	}
});
test("background batch saves only verified files and resumes without transferring completed media", async (t) => {
	const { q, add } = setup(t);
	const id = add("100").id;
	const videos = [1, 2].map((id) => ({
		id,
		_class: "lecture",
		title: "Unit " + id,
		asset: { asset_type: "Video", download_urls: { Video: [{ file: "https://cdn.udemycdn.com/media.mp4?private=token", label: "720" }] } },
	}));
	const connect = async () => ({
		read: async () => ({ id: 100, title: "Demo" }),
		service: { urlBase: "https://example.udemy.com", fetchCourseContent: async () => ({ results: videos }) },
	});
	const stored = new Map(),
		sent = [];
	const api = {
		...drive,
		prepareNames() {},
		save: (key, data) => stored.set(key, data),
		previous: () => null,
		verifiedVideo: (r) => stored.get("C100-L" + r.lesson)?.video,
		transfer: async (r) => {
			sent.push(r.lesson);
			if (r.lesson === "1") q.pause(true);
			return { size: 10, fileId: "file" + r.lesson };
		},
	};
	const audit = async () => ({ verifiedFiles: 2, issues: [] });
	await execute(q, q.claim(id), connect, api, audit);
	assert.equal(q.paused, true);
	assert.deepEqual(sent, ["1"]);
	assert.equal(q.list()[0].state, "waiting");
	q.resume();
	await execute(q, q.claim(id), connect, api, audit);
	assert.deepEqual(sent, ["1", "2"]);
	assert.equal(q.list()[0].state, "verified");
	assert.equal(q.list()[0].report.audit.verifiedFiles, 2);
	assert.ok(!JSON.stringify(q.list()).includes("private=token"));
	assert.ok(!stored.has("course-batch"));
});
test("auth expiry waits for explicit resume, connection failures retry without logging the source", async (t) => {
	const { q, add } = setup(t);
	const id = add("3").id;
	await execute(q, q.claim(id), async () => {
		throw Object.assign(Error("private login"), { status: 401 });
	});
	assert.equal(q.list()[0].state, "login");
	assert.equal(q.next(), undefined);
	q.resume();
	await execute(q, q.claim(id), async () => {
		throw Error("private URL");
	});
	const r = q.list()[0];
	assert.equal(r.state, "retry");
	assert.ok(r.due > Date.now());
	assert.equal(JSON.stringify(r).includes("private"), false);
});
test("Drive audit mismatches cannot be marked complete", async (t) => {
	const { q } = setup(t);
	const { id } = q.add("verify", "15", "example", "mock");
	await execute(q, q.claim(id), null, null, async () => ({ issues: ["missing"] }));
	assert.equal(q.list()[0].state, "partial");
});
