"use strict";
module.exports = function installDirectDrive($, dialog, getService) {
	let busy = false;
	const queueTool = require("node:path").join(require("node:os").homedir(), ".local", "bin", "udemy");
	const installed =
		require("node:fs").existsSync(queueTool) &&
		require("node:fs").existsSync(
			require("node:path").join(require("node:os").homedir(), "Library", "LaunchAgents", "local.udeler.queue.plist")
		);
	if (installed) {
		$(".downloads-sidebar").after($("<a>").addClass("item queue-sidebar").append($("<i>").addClass("tasks icon"), "Hàng đợi"));
		$(document).on("click", ".queue-sidebar", () =>
			require("node:child_process").execFile(queueTool, ["ui"], (err) => {
				if (err) dialog.showErrorBox("Udeler", "Không mở được hàng đợi.");
			})
		);
	}

	$(document).on("click", ".direct-course", async function () {
		if (busy) return;
		busy = true;
		try {
			const course = $(this).closest(".course");
			const id = require("./direct-drive").id(course.attr("course-id"));
			const title = course.find(".coursename").text().trim();
			const choice = await dialog.showMessageBox({
				type: "question",
				message: title,
				detail: "Lưu video và tài liệu được phép lên Drive. Tệp đã xác minh sẽ được bỏ qua. Giữ máy mở và kết nối mạng.",
				buttons: ["Tải ngay", "Sau 5 phút", "Sau 15 phút", "Hủy", ...(installed ? ["Tải nền"] : [])],
				defaultId: 0,
				cancelId: 3,
			});
			if (installed && choice.response === 4) {
				const exec = require("node:util").promisify(require("node:child_process").execFile);
				try {
					const org = new URL(getService().urlBase).hostname.split(".")[0];
					await exec(queueTool, ["download", "--course", id, "--org", org, "--json"]);
					await exec(queueTool, ["ui"]);
				} catch {
					dialog.showErrorBox("Udeler", "Kiểm tra kết nối và hàng đợi. Khóa có thể đang tải ở cửa sổ khác.");
				}
				return;
			}
			const minutes = [0, 5, 15][choice.response];
			if (minutes === undefined) return;
			await require("./batch-ui")($, getService(), false, require("electron").shell, {
				id,
				title,
				url: course.attr("course-url"),
				minutes,
			});
		} finally {
			busy = false;
		}
	});
	$(document).on("click", ".direct-drive", async function () {
		if (busy) return;
		busy = true;
		const button = $(this);
		const course = button.closest(".course");
		const label = button.text();
		try {
			const drive = require("./direct-drive");
			const courseId = drive.id(course.attr("course-id"));
			const title = course.find(".coursename").text();
			button.text("Đọc mục lục…");
			const response = await getService().fetchCourseContent(courseId, "direct");
			const entries = drive.inventory(courseId, response?.results || []);
			const curriculum = (response?.results || []).map((i) => ({ id: i.id, title: i.title, kind: i.asset?.asset_type || i._class }));
			drive.prepareNames(courseId, title, curriculum);
			const catalog = require("node:path").join(drive.root, "C" + courseId + ".json");
			if (!require("node:fs").existsSync(catalog)) drive.save("C" + courseId, { title, curriculum, videos: entries.map((e) => e.row) });
			if (!entries.length) return dialog.showErrorBox("Drive", "Không tìm thấy video.");
			const picker = document.createElement("dialog");
			picker.style.cssText = "width:90%;border:1px solid #ddd;border-radius:12px;padding:22px";
			const heading = document.createElement("h3");
			heading.textContent = title + " · " + entries.length + " video";
			const list = document.createElement("select");
			list.style.cssText = "width:100%;margin-bottom:16px";
			list.size = Math.min(12, entries.length);
			for (const { row } of entries) {
				const option = document.createElement("option");
				option.textContent =
					row.number +
					". " +
					row.title +
					" · " +
					(row.available ? (row.quality || "MP4") + " · " + (row.language || "không phụ đề") : "Chỉ xem Udemy");
				option.disabled = !row.available;
				list.append(option);
			}
			const cancel = document.createElement("button"),
				submit = document.createElement("button");
			cancel.textContent = "Đóng";
			submit.textContent = "Kiểm tra bài đã chọn";
			submit.disabled = true;
			list.onchange = () => (submit.disabled = !entries[list.selectedIndex]?.video);
			list.selectedIndex = -1;
			cancel.onclick = () => picker.close();
			submit.onclick = () => picker.close("select");
			picker.append(heading, list, cancel, submit);
			document.body.append(picker);
			await new Promise((resolve) => {
				picker.onclose = resolve;
				picker.showModal();
			});
			const entry = entries[list.selectedIndex];
			picker.remove();
			if (picker.returnValue !== "select" || !entry?.video) return;
			const { row, video, caption } = entry;
			const answer = await dialog.showMessageBox({
				type: "question",
				buttons: ["Hủy", "Tôi có quyền lưu bài này"],
				defaultId: 0,
				cancelId: 0,
				message: title + "\n" + row.number + ". " + row.title,
				detail: "Chuyển một MP4 và phụ đề nếu có lên Drive riêng. Không gửi nội dung cho AI.",
			});
			if (answer.response !== 1) return;
			const key = "C" + row.course + "-L" + row.lesson;
			const record = { row };
			button.text("Đang chuyển…");
			record.video =
				(await drive.verifiedVideo(row)) || (await drive.transfer(row, video, "video", (p) => button.text("Drive · " + p + "%")));
			const prior = drive.previous(row);
			if (prior?.caption && prior.video?.md5 === record.video.md5 && prior.row.language === row.language) record.caption = prior.caption;
			drive.save(key, record);
			let status = "Video đã xác minh. Không có phụ đề.";
			if (caption) {
				try {
					record.caption = await drive.transfer(row, caption, "caption");
					drive.save(key, record);
					status = "Video và phụ đề đã xác minh. Có thể đọc phụ đề theo mốc thời gian.";
				} catch {
					status = "Video đã xác minh. Chưa chuyển được phụ đề.";
				}
			}
			await dialog.showMessageBox({ message: status, detail: key + " · " + row.title });
		} catch {
			dialog.showErrorBox("Drive", "Chưa xác minh được bài. Kiểm tra phiên đăng nhập, nguồn MP4, kết nối Drive và xung đột bản cũ.");
		} finally {
			button.text(label);
			busy = false;
		}
	});
};
