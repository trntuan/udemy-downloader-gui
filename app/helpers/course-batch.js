"use strict";
const drive = require("./direct-drive");
const normalize = (s) => String(s).normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
async function batch(service, subscriber, notify, api = drive, title = process.env.UDELER_COURSE_TITLE, selected = null) {
	if (!title?.trim()) throw Error("Missing course title");
	const report = { title, state: "searching", done: 0, skipped: 0, failed: 0, captions: 0, missingCaptions: 0, bytes: 0, issues: [] };
	function update(state) {
		report.state = state;
		api.save("course-batch", report);
		notify({ ...report });
	}
	try {
		update("searching");
		let matches;
		if (selected) {
			matches = [selected];
		} else {
			let response;
			try {
				response = await service.fetchSearchCourses(encodeURIComponent(title), 100, subscriber);
			} catch (error) {
				if (!(error.response?.status >= 500)) throw error;
				response = { results: [] };
			}
			matches = response.results.filter((c) => normalize(c.title || c.name) === normalize(title));
			if (!matches.length)
				matches = (await service.fetchCourses(25, subscriber)).results.filter((c) => normalize(c.title || c.name) === normalize(title));
		}
		if (new Set(matches.map((c) => String(c.id))).size !== 1) return update("course-not-unique");
		const course = api.id(matches[0].id);
		report.course = course;
		update("inventory");
		const data = await service.fetchCourseContent(course, "direct");
		if (!data?.results?.length) return update("empty");
		const initial = api.inventory(course, data.results);
		report.total = initial.length;
		report.details = 0;
		const byId = new Map(initial.map((e) => [e.row.lesson, e.row]));
		for (const item of data.results) {
			if (api.shouldPause?.()) return update("paused");
			const row = byId.get(String(item.id));
			if (item._class !== "lecture" || !row || row.reason !== "no-download" || !service.directLesson) continue;
			try {
				const detail = await service.directLesson(course, row.lesson);
				if (String(detail?.id) === row.lesson && detail.asset) {
					item.asset = { ...item.asset, ...detail.asset };
					if (detail.supplementary_assets?.length) item.supplementary_assets = detail.supplementary_assets;
					report.details++;
					update("inventory");
				}
			} catch (error) {
				report.detailHttp = error.response?.status || 0;
				break;
			}
		}
		const entries = api.inventory(course, data.results);
		report.reasons = {};
		for (const { row } of entries) if (row.reason) report.reasons[row.reason] = (report.reasons[row.reason] || 0) + 1;
		report.total = entries.length;
		report.eligible = entries.filter((e) => e.video).length;
		report.otherItems = data.results.filter((item) => item._class !== "chapter").length - entries.length;
		const resources = [];
		let section = 0;
		report.formats = {};
		const curriculum = data.results.map((item) => {
			if (item._class === "chapter") section = item.id;
			const streams = item.asset?.stream_urls?.Video || item.asset?.media_sources || [];
			if (Array.isArray(streams))
				for (const type of new Set(streams.map((s) => s.type))) {
					const label = ["video/mp4", "application/x-mpegURL", "application/x-mpegurl", "application/dash+xml"].includes(type)
						? type
						: "other";
					report.formats[label] = (report.formats[label] || 0) + 1;
				}
			const kind = item.asset?.asset_type || item._class;
			const assets = [...(item.supplementary_assets || [])];
			if (/^(file|e-book|presentation)$/i.test(kind)) assets.push(item.asset);
			const files = assets.map((a) => {
				const file = a.download_urls?.[a.asset_type]?.[0]?.file;
				const available = !!file && a.is_downloadable !== false && !a.media_license_token && !a.is_encrypted;
				if (available) resources.push({ course, chapter: section, lesson: item.id, asset: a.id, file, filename: a.filename });
				return { id: a.id, type: a.asset_type, available };
			});
			return { id: item.id, title: item.title, kind, files };
		});
		report.resources = resources.length;
		const coursePath = matches[0].url;
		const courseUrl =
			typeof coursePath === "string" && /^\/course\/[a-z0-9_-]+\/?$/i.test(coursePath) && service.urlBase
				? service.urlBase + coursePath.replace(/\/?$/, "/")
				: undefined;
		api.prepareNames(course, title, curriculum);
		api.save("C" + course, { title, courseUrl, videos: entries.map((e) => e.row), curriculum });
		report.savedFiles = 0;
		report.resourceErrors = 0;
		// Validate independent receipts concurrently, while serializing all new uploads.
		update("resources");
		const receipts = new Map();
		for (let i = 0; i < resources.length; i += 4) {
			if (api.shouldPause?.()) return update("paused");
			await Promise.all(
				resources.slice(i, i + 4).map(async (asset) => {
					try {
						receipts.set(asset, await api.verifiedResource(asset));
					} catch (error) {
						receipts.set(asset, { error });
					}
				})
			);
		}
		for (const asset of resources) {
			if (api.shouldPause?.()) return update("paused");
			update("resources");
			const key = "C" + course + "-A" + api.id(asset.asset);
			try {
				const prior = receipts.get(asset);
				if (prior?.error) throw prior.error;
				const info = prior || (await api.transfer(asset, asset.file, "resource"));
				api.save(key, { lesson: asset.lesson, chapter: asset.chapter, asset: asset.asset, ...info });
				report.savedFiles++;
				report.bytes += info.size;
			} catch (error) {
				report.resourceErrors++;
				report.issues.push({
					asset: asset.asset,
					reason: [
						"Unsupported source",
						"Unsupported response",
						"Upload failed",
						"Conflict",
						"Verification failed",
						"Checksum mismatch",
					].includes(error.message)
						? error.message
						: "resource-failed",
				});
			}
		}
		if (!entries.length) return update("empty");
		for (const { row, video, caption } of entries) {
			if (api.shouldPause?.()) return update("paused");
			report.current = row.number;
			report.currentTitle = row.title;
			report.quality = row.quality;
			report.percent = 0;
			if (!video) {
				report.skipped++;
				report.issues.push({ lesson: row.lesson, reason: row.reason || "no-direct-mp4" });
				continue;
			}
			update("transferring");
			const key = "C" + course + "-L" + row.lesson;
			const record = { row };
			try {
				const old = api.previous(row);
				record.video = await api.verifiedVideo(row);
				if (!record.video) {
					let source = video;
					for (let attempt = 0; attempt < 2; attempt++) {
						try {
							record.video = await api.transfer(row, source, "video", (p) => {
								if (p >= report.percent + 5 || (p === 100 && report.percent !== 100)) {
									report.percent = p;
									update("transferring");
								}
							});
							break;
						} catch (error) {
							if (attempt || ["Conflict", "Unsupported source", "Missing signature"].includes(error.message)) throw error;
							if ([401, 403].includes(error.status)) {
								const fresh = await service.fetchCourseContent(course, "direct");
								const match = api
									.inventory(course, fresh.results)
									.find((e) => e.row.lesson === row.lesson && e.row.chapter === row.chapter && e.row.quality === row.quality);
								if (!match?.video) throw error;
								source = match.video;
							}
							report.percent = 0;
							update("transferring");
						}
					}
				}
				if (old?.video?.md5 === record.video.md5 && old?.caption && old.row.language === row.language) record.caption = old.caption;
				api.save(key, record);
				report.done++;
				report.bytes += record.video.size;
			} catch (error) {
				report.failed++;
				const reason = [
					"Unsupported source",
					"Unsupported response",
					"Missing signature",
					"Upload failed",
					"Checksum mismatch",
					"Conflict",
					"Verification failed",
					"Timeout",
					"Truncated",
				].includes(error.message)
					? error.message
					: "video-failed";
				report.issues.push({ lesson: row.lesson, reason, http: error.status });
				if (!report.done && report.failed >= 2) break;
				continue;
			}
			if (caption) {
				if (api.shouldPause?.()) return update("paused");
				try {
					const old = record.caption && (await api.stat(api.directory(row) + "/captions.vtt"));
					if (!old || old.Hashes?.md5 !== record.caption.md5) record.caption = await api.transfer(row, caption, "caption");
					api.save(key, record);
					report.captions++;
				} catch {
					report.missingCaptions++;
					report.issues.push({ lesson: row.lesson, reason: "caption-failed" });
				}
			}
		}
		update(report.resourceErrors || report.failed || report.skipped || report.missingCaptions ? "partial" : "verified");
	} catch (e) {
		report.step = report.state;
		report.http = e.response?.status;
		update("error");
	}
	return report;
}
module.exports = { batch };
