#!/usr/bin/env node
"use strict";
process.umask(0o077);
const fs = require("node:fs"),
	path = require("node:path");
const { parseArgs } = require("node:util");
const { Queue, home, label } = require("./queue");

const { spawnSync } = require("node:child_process");

const { loginOrigin } = require("../app/core/sign-in");
const help = `udemy ui                  Mở cửa sổ quản lý hàng đợi
udemy list [--online]     Danh sách cục bộ hoặc danh mục đã đồng bộ
udemy sync                Làm mới danh mục Udemy ở nền
udemy download --course ID [--delay PHÚT]
udemy status [--json]     Trạng thái engine và tiến độ ngoài hàng đợi
udemy pause | resume      Dừng sau tệp hiện tại hoặc chạy tiếp
udemy cancel --job ID     Bỏ tác vụ đang chờ
udemy verify --course ID [--queue]
udemy open --course ID    Mở mục lục học
udemy analyze --course ID Xem độ đầy đủ của dữ liệu và phụ đề
udemy read --course ID --lesson ID --from 0 --to 300
udemy doctor              Kiểm tra cài đặt
Tùy chọn chung: --org TÊN --remote TÊN --json`;
function problem(message) {
	throw Object.assign(Error(message), { public: true });
}
async function cli() {
	const {
		values: v,
		positionals: [cmd = "help", ...extra],
	} = parseArgs({
		allowPositionals: true,
		options: Object.fromEntries([
			...["course", "job", "org", "remote", "delay", "lesson", "from", "to"].map((k) => [k, { type: "string" }]),
			...["online", "queue", "json", "help"].map((k) => [k, { type: "boolean" }]),
		]),
	});
	if (v.help || cmd === "help") return console.log(help);
	if (extra.length) problem("Dùng udemy help để xem cú pháp.");
	if (cmd === "ui") {
		const child = require("node:child_process").spawn(require("electron"), [path.join(__dirname, "dashboard.js")], {
			detached: true,
			stdio: "ignore",
		});
		child.unref();
		return;
	}
	if (v.remote) process.env.GDRIVE_REMOTE = v.remote;
	const remote = process.env.GDRIVE_REMOTE || "udemypro";
	if (!/^[\w-]+$/.test(remote)) problem("Tên kết nối không hợp lệ.");
	const { inventory, organization, legacy, wake } = require("./runtime");
	const drive = require("../app/helpers/direct-drive");
	const { verify } = require("../app/helpers/verify-course");
	const org = v.org || organization();
	loginOrigin(org);
	const course = v.course?.replace(/^C/, "");
	const output = (o) => console.log(JSON.stringify(o, null, v.json ? 0 : 2));
	const q = new Queue();
	try {
		if (cmd === "doctor") {
			const loaded = spawnSync("/bin/launchctl", ["print", "gui/" + process.getuid() + "/" + label], { stdio: "ignore" }).status === 0;
			const ok =
				spawnSync("rclone", ["lsd", remote + ":Udemy/Courses", "--max-depth", "1", "--retries", "1"], { stdio: "ignore", timeout: 30000 })
					.status === 0;
			output({ installed: loaded, drive: ok, electron: fs.existsSync(require("electron")), org, remote, queue: home });
			if (!loaded || !ok) process.exitCode = 1;
			return;
		}
		if (cmd === "list") {
			const catalog = path.join(home, "catalog-" + org + ".json");
			if (v.online && !fs.existsSync(catalog)) problem("Chạy udemy sync rồi kiểm tra udemy status.");
			return output(v.online ? JSON.parse(fs.readFileSync(catalog, "utf8")) : inventory());
		}
		if (cmd === "status") return output({ paused: q.paused, jobs: q.list(), external: legacy() });
		if (cmd === "pause" || cmd === "resume") {
			if (cmd === "pause") q.pause(true);
			else {
				q.resume();
				wake();
			}
			return output({ paused: q.paused });
		}
		if (cmd === "cancel") {
			if (!v.job || !q.cancel(Number(v.job))) problem("Chỉ hủy được tác vụ đang chờ. Với tác vụ đang chạy, dùng pause trước.");
			return output({ cancelled: v.job });
		}
		if (cmd !== "sync" && !/^[1-9]\d*$/.test(course)) problem("Cần --course kèm ID số. Xem udemy list.");
		if (cmd === "verify" && !v.queue) {
			const r = await verify(course);
			if (r.issues.length) process.exitCode = 1;
			return output(r);
		}
		if (cmd === "sync" || cmd === "download" || cmd === "verify") {
			if (cmd === "download" && legacy().some((r) => String(r.course) === course && Date.now() - r.updated < 1800000))
				problem("Khóa đang có lượt tải bên ngoài hàng đợi. Kiểm tra udemy status.");
			const job = q.add(cmd, cmd === "sync" ? "0" : course, org, remote, Math.round(Number(v.delay || 0) * 60000));
			return output({ ...job, paused: q.paused, worker: wake() });
		}
		if (cmd === "read") return output(await require("../study").main(["read", "C" + course + "-L" + drive.id(v.lesson), v.from, v.to]));
		const data = JSON.parse(fs.readFileSync(path.join(drive.root, "C" + course + ".json"), "utf8"));
		if (cmd === "analyze") {
			return output({
				course,
				title: data.title,
				lessons: data.videos.map((r) => {
					const receipt = drive.previous(r);
					return {
						id: r.lesson,
						title: r.title,
						video: !!receipt?.video,
						caption: !!receipt?.caption,
						source: receipt?.caption ? "VTT" : receipt?.video ? "needs-transcription" : r.reason || "pending",
					};
				}),
			});
		}
		if (cmd === "open") {
			const index = path.join(drive.root, "Mục lục · " + require("../app/helpers/course-names").clean(data.title) + ".html");
			if (spawnSync("/usr/bin/open", [index]).status !== 0) problem("Không mở được mục lục.");
			return output({ index });
		}
		problem("Lệnh không hợp lệ. Dùng udemy help.");
	} finally {
		q.close();
	}
}
cli().catch((e) => {
	console.error(JSON.stringify({ error: e.public ? e.message : "Kiểm tra tham số, danh mục cục bộ và kết nối Drive." }));
	process.exitCode = 1;
});
