"use strict";
function duration(seconds) {
	const n = Math.max(0, Math.ceil(seconds));
	return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((x) => String(x).padStart(2, "0")).join(":");
}
function estimate(report, seconds) {
	const video = report.state === "transferring";
	if (!video && report.state !== "resources") return "";
	const n = video ? report.done : report.savedFiles;
	const left = video ? report.eligible - n - report.failed : report.resources - n - report.resourceErrors;
	if (n < 2 || left <= 0) return "Đang đo tốc độ";
	return "Ước tính còn khoảng " + Math.max(1, Math.round((seconds * left) / n / 60)) + " phút cho phần " + (video ? "video" : "tài liệu");
}
module.exports = { duration, estimate };
