"use strict";
const fs = require("node:fs"),
	path = require("node:path"),
	os = require("node:os");
const drive = require("../app/helpers/direct-drive");
const { loginOrigin } = require("../app/core/sign-in");
const { label } = require("./queue");
const { spawnSync } = require("node:child_process");
function organization() {
	let name = process.env.UDELER_ORGANIZATION;
	if (!name) {
		const p = path.join(os.homedir(), "Library", "Application Support", "udemy-downloader-gui", "Settings");
		if (fs.existsSync(p)) name = JSON.parse(fs.readFileSync(p, "utf8")).subdomain;
	}
	name = name || "www";
	loginOrigin(name);
	return name;
}
function inventory() {
	if (!fs.existsSync(drive.root)) return [];
	return fs
		.readdirSync(drive.root)
		.filter((f) => /^C\d+\.json$/.test(f))
		.map((f) => {
			const data = JSON.parse(fs.readFileSync(path.join(drive.root, f), "utf8"));
			return {
				course: f.slice(1, -5),
				title: data.title,
				total: data.videos.length,
				receipts: data.videos.filter((r) => drive.previous(r)?.video).length,
			};
		});
}
function legacy() {
	if (!fs.existsSync(drive.root)) return [];
	const reports = [];
	for (const f of fs.readdirSync(drive.root).filter((f) => /^(course|C\d+)-batch\.json$/.test(f))) {
		const p = path.join(drive.root, f);
		const { course, title, state, done, total, savedFiles, resources, percent, current, eligible, reasons } = JSON.parse(
			fs.readFileSync(p, "utf8")
		);
		if (course && ["searching", "resources", "transferring", "inventory"].includes(state))
			reports.push({
				course,
				title,
				state,
				done,
				total,
				savedFiles,
				resources,
				percent,
				current,
				eligible,
				reasons,
				updated: fs.statSync(p).mtimeMs,
			});
	}
	return reports;
}
function wake() {
	return spawnSync("/bin/launchctl", ["kickstart", "gui/" + process.getuid() + "/" + label], { stdio: "ignore" }).status === 0;
}
module.exports = { organization, inventory, legacy, wake };
