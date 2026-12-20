"use strict";
const { batch } = require("./course-batch");
module.exports = function showCourse($, service, subscriber, shell) {
	const panel = $("<main>").css({ padding: "36px 30px", maxWidth: "780px", margin: "0 auto", fontSize: "16px", lineHeight: 1.6 });
	$("body").empty().css({ background: "#f7f7fc", height: "auto", overflow: "auto", color: "#29243b" }).append(panel);
	const run = () =>
		batch(service, subscriber, (r) => {
			const state = {
				searching: "Đang tìm khóa học",
				inventory: "Đang kiểm kê bài học" + (r.details ? " · " + r.details + " / " + r.total : ""),
				resources: "Đang kiểm tra và chuyển tài liệu",
				transferring: r.percent >= 100 ? "Đang xác minh video " + r.current : "Đang chuyển video " + r.current + " · " + r.percent + "%",
				partial: r.eligible === 0 ? "Chưa có nguồn MP4 phù hợp" : "Còn bài chưa chuyển được",
				verified: "Đã xác minh toàn bộ video và tệp đính kèm",
				error: (r.step === "searching" ? "Không lấy được danh sách khóa" : "Không đọc được mục lục") + (r.http ? " · HTTP " + r.http : ""),
				empty: "Không tìm thấy video",
				"course-not-unique": "Chưa xác định được đúng khóa",
			};
			const complete = r.state === "verified";
			const accent = complete ? "#09755f" : "#6637bc";
			panel
				.empty()
				.append(
					$("<strong>").text("UDEMY   →   GOOGLE DRIVE").css({ color: accent, letterSpacing: "1.5px", fontSize: 12 }),
					$("<h2>").text(r.title).css({ margin: "10px 0 24px" })
				);
			const card = $("<section>").css({ padding: 24, borderRadius: 15, background: "white", border: "1px solid #e4e1ef" }).appendTo(panel);
			card.append($("<h3>").text(state[r.state]));
			if (r.state === "transferring") card.append($("<p>").text(r.currentTitle + " · " + (r.quality || "MP4")));
			const line = (label, n, total, percent) => {
				const track = $("<div>").css({ background: "#efedf5", height: 8, borderRadius: 20, margin: "8px 0 20px", overflow: "hidden" });
				track.append($("<div>").css({ background: accent, height: "100%", width: Math.min(100, percent) + "%" }));
				card.append($("<div>").text(label + " · " + n + " / " + total), track);
			};
			if (r.total) line("Video đã xác minh", r.done, r.total, (100 * r.done) / r.total);
			if (r.resources) line("Tài liệu đã xác minh", r.savedFiles, r.resources, (100 * r.savedFiles) / r.resources);
			if (r.bytes) card.append($("<p>").text((r.bytes / 1e6).toFixed(1) + " MB trên Drive · " + r.captions + " phụ đề"));
			if (r.skipped || r.failed || r.resourceErrors || r.missingCaptions)
				card.append(
					$("<p>").text(r.skipped + " video thiếu nguồn phù hợp · " + (r.failed + (r.resourceErrors || 0) + r.missingCaptions) + " lỗi")
				);
			if (["error", "empty", "course-not-unique", "partial"].includes(r.state))
				card.append($("<button>").addClass("ui purple button").text("Thử lại").one("click", run));
			if (/^[A-Za-z0-9_-]+$/.test(process.env.UDELER_COURSE_FOLDER || ""))
				card.append(
					$("<button>")
						.addClass("ui basic button")
						.text("Mở thư mục Drive")
						.on("click", () => shell.openExternal("https://drive.google.com/drive/folders/" + process.env.UDELER_COURSE_FOLDER))
				);
			if (["resources", "transferring", "inventory"].includes(r.state))
				panel.append(
					$("<p>")
						.css({ fontSize: 14, color: "#605a72", marginTop: 18 })
						.text("Giữ ứng dụng mở trong khi chuyển. Video không được lưu trên Mac.")
				);
		});
	run();
};
