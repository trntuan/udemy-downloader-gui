"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { names } = require("./course-names");
const escape = (value) =>
	String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function render(root, course) {
	const read = (suffix) => {
		const p = path.join(root, "C" + course + suffix + ".json");
		return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null;
	};
	const data = read("");
	if (!data?.curriculum) return;
	const map = names(data.title, data.curriculum);
	let videos = 0,
		files = 0,
		body = "";
	const link = (file, text) =>
		file?.fileId && /^[\w-]+$/.test(file.fileId)
			? '<a target="_blank" rel="noreferrer" href="https://drive.google.com/file/d/' + file.fileId + '/view">' + escape(text) + " ↗</a>"
			: "";
	for (const item of data.curriculum) {
		if (!/^\d+$/.test(item.id)) continue;
		if (item.kind === "chapter") {
			if (body) body += "</section>";
			body += "<section><h2>" + escape(map.sections[item.id]) + "</h2>";
			continue;
		}
		const video = read("-L" + item.id)?.video;
		const actions = [];
		if (video?.fileId) {
			actions.push(link(video, "Xem video"));
			videos++;
		} else if (/^video/i.test(item.kind)) actions.push("<small>Chờ chuyển</small>");
		for (const f of item.files || []) {
			if (!/^\d+$/.test(f.id)) continue;
			const asset = read("-A" + f.id);
			if (asset?.fileId) {
				actions.push(link(asset, asset.name));
				files++;
			}
		}
		if (!actions.length) actions.push("<small>" + (item.kind === "practice" ? "Bài tập trên Udemy" : "Đọc trên Udemy") + "</small>");
		body += "<article><span>" + escape(map.lessons[item.id].name) + "</span><aside>" + actions.join(" ") + "</aside></article>";
	}
	const page = `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(data.title)}</title><style>
*{box-sizing:border-box}body{background:#f4f6fa;color:#192842;margin:0 auto;max-width:940px;padding:36px 20px;font:16px/1.55 system-ui}
header{color:#21635c;font-weight:700;font-size:13px;letter-spacing:.08em}h1{font-size:clamp(24px,4vw,34px);margin:8px 0 4px;line-height:1.25}
p,small{color:#526480}input{padding:13px 17px;border-radius:12px;border:1px solid #becbdc;width:100%;font:inherit}
section{background:white;border-radius:16px;margin-top:22px;overflow:hidden;border:1px solid #dde6ee}
h2{font-size:18px;background:#e6f1f0;color:#17534f;margin:0;padding:15px 20px}article{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:15px 20px;border-top:1px solid #eef1f6}
aside{display:flex;gap:8px;flex-wrap:wrap}a{color:#124ca2;font-weight:600;font-size:14px;text-decoration:none;padding:6px 11px;background:#edf4ff;border-radius:8px;overflow-wrap:anywhere}a:hover{text-decoration:underline}
[hidden]{display:none}</style>
<header>THƯ VIỆN CÁ NHÂN &nbsp; / &nbsp; MỤC LỤC</header><h1>${escape(data.title)}</h1>
<p>Đã lưu ${videos} / ${data.videos.length} video và ${files} tài liệu trên Drive. Tải lại trang để cập nhật.</p>
<input type="search" aria-label="Tìm bài" placeholder="Tìm tên bài, số bài hoặc chương…">
<main>${body}</section></main>
<script>
const norm=s=>s.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/đ/g,"d");
document.querySelector("input").oninput=e=>{
const q=norm(e.target.value.trim());
for(const s of document.querySelectorAll("section")){
const h=norm(s.querySelector("h2").textContent);
for(const a of s.querySelectorAll("article"))a.hidden=!norm(a.textContent).includes(q)&&!h.includes(q);
s.hidden=!s.querySelector("article:not([hidden])");
}};
</script></html>`;
	const target = path.join(root, "Mục lục · " + map.course + ".html");
	fs.writeFileSync(target + ".tmp", page, { mode: 0o600 });
	fs.renameSync(target + ".tmp", target);
	return target;
}
module.exports = { render };
