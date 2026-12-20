"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { promisify } = require("node:util");
const execFile = promisify(require("node:child_process").execFile);

function checkSpace(directory) {
	const { bavail, bsize } = fs.statfsSync(directory);
	if (bavail * bsize < 3 * 1024 ** 3) throw new Error("Cần ít nhất 3 GiB trống để bắt đầu bài tiếp theo.");
}

async function uploadLecture(root, course, chapter) {
	const directory = path.join(root, course, chapter);
	if (!directory.startsWith(root + path.sep) || fs.realpathSync(directory) !== directory)
		throw new Error("Thư mục tải tạm không hợp lệ.");
	const files = fs.readdirSync(directory).map(name => {
		const file = path.join(directory, name);
		const stat = fs.lstatSync(file);
		if (!stat.isFile() || !stat.size || /\.(mtd|part)$/i.test(name)) throw new Error("Tệp chưa hoàn tất: " + name);
		return { file, stat };
	});
	if (!files.length) return;
	const remote = process.env.GDRIVE_REMOTE || "udemypro";
	if (!/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(remote)) throw new Error("Tên kết nối Drive không hợp lệ.");
	const destination = remote + ":Udemy/Courses/" + path.relative(root, directory).split(path.sep).join("/");
	const run = (command, ...flags) => execFile("rclone", [command, directory, destination, "--checksum", "--log-level", "ERROR", ...flags]);
	await run("copy", "--immutable", "--transfers", "1");
	await run("check", "--one-way");
	for (const { file, stat } of files) {
		const current = fs.lstatSync(file);
		if (current.ino !== stat.ino || current.ctimeMs !== stat.ctimeMs || current.size !== stat.size)
			throw new Error("Tệp đã thay đổi trong khi tải lên.");
	}
	for (const { file } of files) fs.unlinkSync(file);
}

module.exports = { checkSpace, uploadLecture };
