"use strict";
const $ = (id) => document.getElementById(id);
const call = window.udeler.call;
const titles = new Map();
let paused = false,
	syncing = false;
const show = (msg) => ($("notice").textContent = msg);
function el(tag, text) {
	const e = document.createElement(tag);
	e.textContent = text;
	return e;
}
async function catalog() {
	const data = await call("list");
	if (data.error) {
		show(data.error);
		return;
	}
	const current = $("courses").value;
	$("courses").length = 1;
	for (const c of data) {
		titles.set(c.course, c.title);
		const opt = el("option", data.filter((x) => x.title === c.title).length > 1 ? c.title + " · " + c.course : c.title);
		opt.value = c.course;
		opt.dataset.course = c.course;
		$("courses").append(opt);
	}
	if (titles.has(current)) $("courses").value = current;
}
async function act(cmd, id) {
	const r = await call(cmd, id, Number($("delay").value));
	if (r.error) show(r.error);
	else if (r.worker === false) show("Đã ghi hàng đợi. Kiểm tra dịch vụ bằng udemy doctor.");
	else if (r.added === false) show("Tác vụ đã có trong hàng đợi.");
	else
		show(
			{
				sync: "Đang làm mới danh sách…",
				pause: "Sẽ dừng sau tệp đang chuyển.",
				resume: "Đã tiếp tục.",
				cancel: "Đã hủy tác vụ.",
				open: "Đã mở mục lục.",
			}[cmd] || "Đã thêm vào hàng đợi."
		);
	if (cmd === "sync" && !r.error) syncing = true;
	await refresh();
}
for (const [id, cmd] of [
	["add", "download"],
	["verify", "verify"],
	["open", "open"],
])
	$(id).onclick = () => {
		const c = $("courses").value;
		if (!c) return show("Hãy chọn một khóa học.");
		return act(cmd, c);
	};
$("login").onclick = () => call("login");
$("sync").onclick = () => act("sync");
$("pause").onclick = () => act(paused ? "resume" : "pause");
const states = {
	waiting: "Chờ",
	running: "Đang chạy",
	retry: "Chờ thử lại",
	login: "Cần đăng nhập",
	verified: "Đã xác minh",
	failed: "Có lỗi",
	partial: "Chưa đủ",
	cancelled: "Đã hủy",
	inventory: "Kiểm kê",
	resources: "Tài liệu",
	transferring: "Video",
};
function row(job, external = false) {
	const r = job.report || job;
	const title = job.kind === "sync" ? "Đồng bộ danh sách" : r.title || titles.get(job.course) || job.course;
	const card = el("article", ""),
		head = el("header", "");
	head.append(el("b", (job.kind === "verify" ? "Kiểm tra · " : "") + title), el("span", states[job.state] || job.state));
	card.append(head);
	const lines = [];
	if (r.total) lines.push((r.done || 0) + "/" + r.total + " video");
	if (r.resources) lines.push((r.savedFiles || 0) + "/" + r.resources + " tài liệu");
	const protectedCount = r.reasons?.protected || 0;
	if (protectedCount) lines.push(protectedCount + " video được bảo vệ");
	if (r.eligible + protectedCount < r.total) lines.push(r.total - r.eligible - protectedCount + " video chưa có nguồn phù hợp");
	if (r.state === "transferring" && ["running", "transferring"].includes(job.state))
		lines.push("Video " + r.current + " · " + r.percent + "%");
	if (r.verifiedFiles != null) lines.push(r.verifiedFiles + " tệp khớp");
	if (r.count != null) lines.push(r.count + " khóa học");
	if (r.bytes) lines.push((r.bytes / 1e6).toFixed(1) + " MB");
	if (job.state === "login") lines.push("Đăng nhập lại bằng Udeler rồi bấm Tiếp tục");
	if (job.error && job.state !== "login")
		lines.push(
			{
				"audit-mismatch": "Cần kiểm tra lại tệp trên Drive",
				"connection-or-storage": "Kiểm tra kết nối, mục lục hoặc ổ lưu trữ",
				"transfer-failed": "Chưa chuyển được một số tệp",
				"course-not-found": "Không tìm thấy khóa",
				"worker-interrupted": "Lượt tải bị gián đoạn",
			}[job.error] || job.error
		);
	if (r.currentTitle && job.state === "running") lines.push(r.currentTitle);
	if (["waiting", "retry"].includes(job.state) && job.due > Date.now())
		lines.push("Còn " + Math.ceil((job.due - Date.now()) / 1000) + " giây trước khi sẵn sàng");
	if (external) lines.push("Cập nhật " + new Date(job.updated).toLocaleTimeString("vi-VN"));
	if (r.eta && job.state === "running") lines.push(r.eta);
	if (lines.length) card.append(el("p", lines.join(" · ")));
	if (r.total) {
		const bar = el("progress", "");
		bar.max = r.total + (r.resources || 0);
		bar.value = (r.done || 0) + (r.savedFiles || 0);
		card.append(bar);
	}
	if (!external && ["waiting", "retry", "login"].includes(job.state)) {
		const b = el("button", "Hủy");
		b.onclick = () => act("cancel", job.id);
		card.append(b);
	}
	if (!external && job.kind === "download" && ["verified", "partial"].includes(job.state)) {
		const b = el("button", "Mở mục lục");
		b.onclick = () => act("open", job.course);
		card.append(b);
	}
	return card;
}
async function refresh() {
	const data = await call("status");
	if (data.error) return show(data.error);
	paused = data.paused || data.jobs.some((j) => j.state === "login");
	$("pause").disabled = false;
	$("pause").textContent = paused || data.jobs.some((j) => j.state === "login") ? "Tiếp tục" : "Tạm dừng";
	$("jobs").replaceChildren(...data.jobs.map((j) => row(j)));
	if (!data.jobs.length) $("jobs").append(el("p", "Chưa có tác vụ."));
	$("external").replaceChildren();
	if (data.external.length)
		$("external").append(
			el("h2", "Lượt tải bên ngoài hàng đợi"),
			el("p", "Chỉ theo dõi. Các nút tạm dừng và tiếp tục không tác động đến các lượt này."),
			...data.external.map((j) => row(j, true))
		);
	if (syncing && !data.jobs.some((j) => j.kind === "sync" && ["running", "retry", "waiting"].includes(j.state))) {
		syncing = false;
		await catalog();
		show(data.jobs.find((j) => j.kind === "sync")?.state === "verified" ? "Đã làm mới danh sách." : "Kiểm tra trạng thái đồng bộ.");
	}
	$("clock").textContent = (paused ? "Đang tạm dừng · " : "") + "Cập nhật " + new Date().toLocaleTimeString("vi-VN");
}
window.ready = catalog().then(refresh);
setInterval(refresh, 4000);
