"use strict";
const fs = require("node:fs");
const path = require("node:path");
const drive = require("./direct-drive");

function compare(expected, files, html) {
	const byId = new Map(files.filter((f) => !f.IsDir && f.ID).map((f) => [f.ID, f]));
	const links = new Set(Array.from(html.matchAll(/https:\/\/drive\.google\.com\/file\/d\/([\w-]+)\/view/g), (m) => m[1]));
	const issues = [];
	const seen = new Set();
	let bytes = 0;
	for (const { label, receipt, link } of expected) {
		const file = byId.get(receipt?.fileId);
		if (!file || !receipt.md5 || file.Size !== receipt.size || file.Hashes?.md5 !== receipt.md5) {
			issues.push(label + " · thiếu tệp hoặc sai kích thước/MD5");
			continue;
		}
		if (link && !links.has(file.ID)) issues.push(label + " · thiếu liên kết trong mục lục");
		if (!seen.has(file.ID)) bytes += file.Size;
		seen.add(file.ID);
	}
	for (const key of links) if (!byId.has(key)) issues.push("Liên kết trỏ ngoài danh sách tệp hiện có");
	return { verifiedFiles: seen.size, bytes, issues };
}

async function verify(course) {
	const prefix = "C" + drive.id(course);
	const read = (suffix) => {
		const p = path.join(drive.root, prefix + suffix + ".json");
		return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
	};
	const data = read(""),
		map = read("-names");
	if (!data?.curriculum || !map) throw Error("Missing inventory");
	const expected = [];
	for (const video of data.videos) {
		const record = read("-L" + drive.id(video.lesson));
		expected.push({ label: video.title, receipt: record?.video, link: true });
		if (video.language || record?.caption) expected.push({ label: video.title + " · VTT", receipt: record?.caption });
	}
	for (const item of data.curriculum)
		for (const file of item.files || []) {
			if (file.available) expected.push({ label: item.title, receipt: read("-A" + drive.id(file.id)), link: true });
		}
	const remote = process.env.GDRIVE_REMOTE || "udemypro";
	if (!/^[\w-]+$/.test(remote) || path.basename(map.course) !== map.course || !map.course || /^\.{1,2}$/.test(map.course))
		throw Error("Invalid folder");
	const files = JSON.parse(
		await drive.run("lsjson", remote + ":Udemy/Courses/" + map.course, "-R", "--fast-list", "--hash", "--hash-type", "MD5")
	);
	const html = fs.readFileSync(path.join(drive.root, "Mục lục · " + require("./course-names").clean(data.title) + ".html"), "utf8");
	return compare(expected, files, html);
}
module.exports = { compare, verify };
