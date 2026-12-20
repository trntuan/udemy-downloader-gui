"use strict";
// Read-only interface. Never expose a signed source URL or the Drive configuration.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const drive = require("./app/helpers/direct-drive");
function cues(vtt, start, end) {
	const seconds = (value) => value.split(":").reduce((n, x) => 60 * n + Number(x), 0);
	const results = [];
	for (const block of vtt.replace(/\r/g, "").split(/\n[ \t]*\n/)) {
		const lines = block.split("\n");
		const i = lines.findIndex((line) => line.includes("-->"));
		const match = lines[i]?.match(/^((?:\d+:)?\d\d:\d\d\.\d{3})\s+-->\s+((?:\d+:)?\d\d:\d\d\.\d{3})/);
		if (!match || seconds(match[2]) <= start || seconds(match[1]) >= end) continue;
		results.push({
			from: match[1],
			to: match[2],
			text: lines
				.slice(i + 1)
				.join(" ")
				.replace(/<[^>]*>/g, "")
				.trim(),
		});
	}
	return results;
}
async function main([cmd = "list", key, from = "0", to = "300"]) {
	if (cmd === "list")
		return fs.existsSync(drive.root)
			? fs
					.readdirSync(drive.root)
					.filter((f) => /^C\d+(-L\d+)?\.json$/.test(f))
					.map((f) => f.slice(0, -5))
			: [];
	if (cmd === "verify" && /^C\d+$/.test(key)) {
		const result = await require("./app/helpers/verify-course").verify(key.slice(1));
		if (result.issues.length) process.exitCode = 1;
		return result;
	}
	if (!/^C\d+(-L\d+)?$/.test(key)) throw Error();
	const data = JSON.parse(fs.readFileSync(path.join(drive.root, key + ".json"), "utf8"));
	if (cmd === "show") return data.videos ? data : { lesson: data.row, videoVerified: !!data.video, captionVerified: !!data.caption };
	const start = Number(from),
		end = Number(to);
	if (cmd !== "read" || !data.caption || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end - start > 600)
		throw Error();
	const file = drive.directory(data.row) + "/captions.vtt";
	const vtt = await drive.run("cat", file, "--count", String(2 * 1024 ** 2 + 1));
	if (createHash("md5").update(vtt).digest("hex") !== data.caption.md5) throw Error();
	return { source: key, language: data.row.language, cues: cues(vtt, start, end) };
}
if (require.main === module)
	main(process.argv.slice(2))
		.then((result) => console.log(JSON.stringify(result, null, 2)))
		.catch(() => {
			if (process.argv[2] === "verify") console.error("Kiểm tra mã khóa, mục lục đã lưu và kết nối Drive.");
			else console.error("Kiểm tra mã bài, phụ đề đã xác minh, kết nối Drive và khoảng thời gian tối đa 600 giây.");
			process.exitCode = 1;
		});
module.exports = { cues, main };
