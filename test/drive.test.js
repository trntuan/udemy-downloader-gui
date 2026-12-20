const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { uploadLecture } = require("../app/helpers/drive");

test("Drive removes verified files only and preserves conflicts", {
	skip: spawnSync("rclone", ["version"]).status !== 0,
}, async t => {
	const root = fs.realpathSync(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "udeler-")));
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	process.env.GDRIVE_REMOTE = "testdrive";
	process.env.RCLONE_CONFIG = path.join(root, "test.conf");
	process.env.RCLONE_CONFIG_TESTDRIVE_TYPE = "alias";
	process.env.RCLONE_CONFIG_TESTDRIVE_REMOTE = path.join(root, "cloud");
	const local = path.join(root, "course", "chapter", "example.txt");
	const remote = path.join(root, "cloud", "Udemy", "Courses", "course", "chapter", "example.txt");
	fs.mkdirSync(path.dirname(local), { recursive: true });
	fs.writeFileSync(local, "first");
	await uploadLecture(root, "course", "chapter");
	assert.equal(fs.existsSync(local), false);
	assert.equal(fs.readFileSync(remote, "utf8"), "first");
	fs.writeFileSync(local, "other");
	await assert.rejects(uploadLecture(root, "course", "chapter"));
	assert.equal(fs.readFileSync(remote, "utf8"), "first");
	assert.equal(fs.readFileSync(local, "utf8"), "other");
});

test("Drive rejects unfinished files and paths outside the staging directory", async t => {
	const root = fs.realpathSync(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "udeler-")));
	t.after(() => fs.rmSync(root, { recursive: true, force: true }));
	const chapter = path.join(root, "course", "chapter");
	fs.mkdirSync(chapter, { recursive: true });
	const partial = path.join(chapter, "lecture.part");
	fs.writeFileSync(partial, "unfinished");
	await assert.rejects(uploadLecture(root, "course", "chapter"), /chưa hoàn tất/);
	assert.equal(fs.readFileSync(partial, "utf8"), "unfinished");
	await assert.rejects(uploadLecture(root, "..", "outside"), /không hợp lệ/);
});
