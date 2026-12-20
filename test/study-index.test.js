const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { names } = require("../app/helpers/course-names");
const { render } = require("../app/helpers/study-index");
test("readable study index follows the curriculum and only links verified files", (t) => {
	const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "study-test-"));
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	const data = {
		title: "Môn học",
		videos: [{}, {}],
		curriculum: [
			{ id: 7, kind: "chapter", title: "Chủ đề / lý thuyết" },
			{ id: 81, kind: "Article", title: "Đọc trước" },
			{ id: 83, kind: "Video", title: "Ví dụ <script>" },
			{ id: 90, kind: "Video", title: "Thực hành" },
		],
	};
	const map = names(data.title, data.curriculum);
	assert.equal(map.lessons[83].name, "Bài 02 · Ví dụ script");
	assert.ok(!map.sections[7].includes("/"));
	fs.writeFileSync(path.join(root, "C1.json"), JSON.stringify(data));
	fs.writeFileSync(path.join(root, "C1-L83.json"), JSON.stringify({ video: { fileId: "sample" } }));
	const html = fs.readFileSync(render(root, "1"), "utf8");
	assert.match(html, /1 \/ 2 video/);
	assert.match(html, /file\/d\/sample\/view/);
	assert.match(html, /Chờ chuyển/);
	assert.doesNotMatch(html, /Ví dụ <script>/);
});

test("audit checks file identity, size, checksum and links without changing Drive", () => {
	const { compare } = require("../app/helpers/verify-course");
	const expected = [{ label: "Video", link: true, receipt: { fileId: "demo", size: 9, md5: "abc" } }];
	const files = [{ ID: "demo", Size: 9, Hashes: { md5: "abc" } }];
	const html = "https://drive.google.com/file/d/demo/view";
	assert.deepEqual(compare(expected, files, html), { verifiedFiles: 1, bytes: 9, issues: [] });
	assert.equal(compare(expected, files, "").issues.length, 1);
	assert.equal(compare(expected, [], html).verifiedFiles, 0);
	assert.equal(compare(expected, [{ ...files[0], Size: 8 }], html).verifiedFiles, 0);
	assert.equal(compare(expected, [{ ...files[0], Hashes: { md5: "bad" } }], html).verifiedFiles, 0);
});
