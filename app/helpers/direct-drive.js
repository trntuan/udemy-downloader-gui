"use strict";
const { spawn, execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { pipeline } = require("node:stream/promises");
const { createHash, randomUUID } = require("node:crypto");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(require("node:os").homedir(), "Library", "Application Support", "Udeler", "direct");
const remote = process.env.GDRIVE_REMOTE || "udemypro";
function id(value) {
	if (!/^\d+$/.test(String(value))) throw Error("Invalid ID");
	return String(value);
}
const { names, clean } = require("./course-names");
const layouts = new Map();
function layout(course) {
	const key = id(course);
	if (!layouts.has(key)) {
		const file = path.join(root, "C" + key + "-names.json");
		if (fs.existsSync(file)) layouts.set(key, JSON.parse(fs.readFileSync(file, "utf8")));
	}
	return layouts.get(key);
}
function prepareNames(course, title, curriculum) {
	const proposed = names(title, curriculum);
	const existing = layout(course);
	if (existing) {
		proposed.course = existing.course;
		for (const [lesson, info] of Object.entries(proposed.lessons)) {
			if (existing.lessons[lesson]) Object.assign(info, { section: existing.lessons[lesson].section, name: existing.lessons[lesson].name });
		}
	}
	save("C" + id(course) + "-names", proposed);
	layouts.set(id(course), proposed);
}
function mediaName(row) {
	const item = layout(row.course)?.lessons[id(row.lesson)];
	return item ? clean(item.name) + ".mp4" : "video.mp4";
}
function directory(row) {
	if (!/^[\w-]+$/.test(remote)) throw Error("Invalid remote");
	const map = layout(row.course);
	const item = map?.lessons[id(row.lesson)];
	if (item) return remote + ":Udemy/Courses/" + [map.course, item.section, item.name].map(clean).join("/");
	return remote + ":Udemy/Courses/C" + id(row.course) + "/S" + id(row.chapter) + "/L" + id(row.lesson);
}
function safe(url) {
	try {
		const u = new URL(url);
		return (
			u.protocol === "https:" &&
			!u.username &&
			!u.password &&
			!u.port &&
			/(^|\.)(udemy\.com|udemycdn\.com|udemycdn-a\.akamaihd\.net)$/i.test(u.hostname) &&
			!/(encrypted-files|\.m3u8|\.mpd)/i.test(decodeURIComponent(u.pathname))
		);
	} catch {
		return false;
	}
}
function inventory(course, results) {
	let chapter = 0;
	const rows = [];
	for (const item of results) {
		if (item._class === "chapter") chapter = item.id;
		const a = item.asset;
		if (item._class !== "lecture" || !/^video/i.test(a?.asset_type)) continue;
		const options = Array.isArray(a.download_urls?.Video) ? a.download_urls.Video : [];
		const playback = a.stream_urls?.Video || a.media_sources;

		const sources = [...options];
		if (Array.isArray(playback)) {
			for (const src of playback) {
				if (src.type === "video/mp4" && !src.drm && !src.is_encrypted && !src.key_systems)
					sources.push({ file: src.file || src.src, type: src.type, label: src.label, playback: true });
			}
		}
		const video =
			!a.media_license_token &&
			!a.is_encrypted &&
			a.is_downloadable !== false &&
			sources
				.filter((v) => safe(v.file) && (v.type === "video/mp4" || /\.mp4$/i.test(new URL(v.file).pathname)))
				.sort((a, b) => (parseInt(b.label) || 0) - (parseInt(a.label) || 0))[0];
		const captions = (a.captions || []).filter((c) => safe(c.url));
		const caption =
			captions.find((c) => /^vi/i.test(c.locale_id || c.video_label)) ||
			captions.find((c) => /^en/i.test(c.locale_id || c.video_label)) ||
			captions[0];
		const row = {
			course: id(course),
			chapter: id(chapter),
			lesson: id(item.id),
			number: rows.length + 1,
			title: item.title,
			available: Boolean(video),
			reason: video
				? undefined
				: a.media_license_token || a.is_encrypted
					? "protected"
					: a.is_downloadable === false
						? "disabled"
						: options.length
							? "unsupported-format"
							: "no-download",
			downloadOptions: options.length,
			source: video ? (video.playback ? "stream-mp4" : "download") : undefined,
			captionTracks: a.captions?.length || 0,
			quality: video?.label,
			language: caption?.locale_id || caption?.video_label || (caption ? "?" : null),
		};
		rows.push({ row, video: video?.file, caption: caption?.url });
	}
	return rows;
}
function save(name, data) {
	fs.mkdirSync(root, { recursive: true, mode: 0o700 });
	const tmp = path.join(root, randomUUID());
	fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600, flag: "wx" });
	fs.renameSync(tmp, path.join(root, name + ".json"));
	const match = /^C(\d+)(?:-[AL]\d+)?$/.exec(name);
	if (match) {
		try {
			require("./study-index").render(root, match[1]);
		} catch {
			console.warn("Không cập nhật được mục lục học tập.");
		}
	}
}
function open(url, redirects = 3) {
	return new Promise((resolve, reject) => {
		if (!safe(url) || redirects < 0) return reject(Error("Unsupported source"));
		const req = https.get(url, (res) => {
			if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
				res.destroy();
				try {
					resolve(open(new URL(res.headers.location, url).href, redirects - 1));
				} catch {
					reject(Error("Redirect"));
				}
			} else resolve(res);
		});
		req.setTimeout(60000, () => req.destroy(Error("Timeout")));
		req.on("error", reject);
	});
}
const run = async (...args) => (await promisify(execFile)("rclone", [...args, "--retries", "1"], { maxBuffer: 4 * 1024 ** 2 })).stdout;
async function stat(file) {
	try {
		return JSON.parse(await run("lsjson", file, "--stat", "--hash", "--hash-type", "MD5"));
	} catch (err) {
		if ([3, 4].includes(err.code)) return null;
		throw err;
	}
}
async function transfer(row, url, kind, progress = () => {}, source = open) {
	const video = kind === "video";
	const dir = directory(row);
	const resource = kind === "resource";
	const ordinal = layout(row.course)?.lessons[id(row.lesson)]?.files?.[row.asset];
	const resourceName = (ordinal > 1 ? ordinal + " · " : "") + clean(row.filename || "Tài liệu");
	const final = dir + "/" + (resource ? resourceName : video ? mediaName(row) : "captions.vtt");
	let input = await source(url);
	// Captions often arrive chunked. Bound this buffer to small text only.
	if (!resource && !video && input.statusCode === 200 && !input.headers["content-length"]) {
		const pieces = [];
		let total = 0;
		for await (const chunk of input) {
			total += chunk.length;
			if (total > 2 * 1024 ** 2) throw Error("Caption too large");
			pieces.push(chunk);
		}
		const headers = { ...input.headers, "content-length": String(total) };
		input = require("node:stream").Readable.from(pieces);
		input.headers = headers;
		input.statusCode = 200;
	}
	const size = Number(input.headers["content-length"]);
	const type = (input.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
	if (
		input.statusCode !== 200 ||
		!Number.isSafeInteger(size) ||
		size < 1 ||
		input.headers["content-encoding"] ||
		(resource
			? ["text/html", "application/json"].includes(type)
			: video
				? !["video/mp4", "application/octet-stream"].includes(type)
				: size > 2 * 1024 ** 2)
	) {
		input.destroy();
		throw Object.assign(Error("Unsupported response"), { status: input.statusCode });
	}
	const tmp = dir + "/" + randomUUID() + ".part";
	const hash = createHash("md5");
	let count = 0,
		header = Buffer.alloc(0);
	async function* checked(stream) {
		for await (const chunk of stream) {
			count += chunk.length;
			if (count > size) throw Error("Overflow");
			hash.update(chunk);
			progress(Math.floor((100 * count) / size));
			if (!resource && header.length < 12) {
				header = Buffer.concat([header, chunk]);
				if (header.length < 12) continue;
				if (video ? header.toString("ascii", 4, 8) !== "ftyp" : !/^\uFEFF?WEBVTT\s/.test(header.toString()))
					throw Error("Missing signature");
				yield header;
				header = header.subarray(0, 12);
			} else yield chunk;
		}
		if (count !== size || (!resource && count < 12)) throw Error("Truncated");
	}
	let moved = false;
	const child = spawn(
		"rclone",
		["rcat", tmp, "--size", String(size), "--drive-chunk-size", "8M", "--drive-upload-cutoff", "8M", "--retries", "1"],
		{ stdio: ["pipe", "ignore", "ignore"] }
	);
	const done = new Promise((resolve, reject) => {
		child.once("error", reject);
		child.once("close", (code) => (code === 0 ? resolve() : reject(Error("Upload failed"))));
	});
	try {
		await Promise.all([pipeline(input, checked, child.stdin), done]);
		const md5 = hash.digest("hex");
		const matches = (f) => f?.Size === size && f.Hashes?.md5 === md5;
		if (!matches(await stat(tmp))) throw Error("Checksum mismatch");
		const old = await stat(final);
		if (old && !matches(old)) throw Error("Conflict");
		if (!old) {
			await run("moveto", tmp, final, "--immutable");
			moved = true;
		}
		const result = await stat(final);
		if (!matches(result)) throw Error("Verification failed");
		return { size, md5, fileId: result.ID, ...(resource ? { name: result.Name } : {}) };
	} finally {
		input.destroy();
		if (child.exitCode === null) child.kill();
		await done.catch(() => {});
		if (!moved) await run("deletefile", tmp).catch(() => {});
	}
}
async function verifiedResource(row) {
	const receipt = path.join(root, "C" + id(row.course) + "-A" + id(row.asset) + ".json");
	if (!fs.existsSync(receipt)) return null;
	const prior = JSON.parse(fs.readFileSync(receipt, "utf8"));
	if (prior.lesson !== row.lesson || prior.chapter !== row.chapter || !prior.name || path.basename(prior.name) !== prior.name) return null;
	const dest = await stat(directory(row) + "/" + prior.name);
	if (!dest) return null;
	if (dest.Size !== prior.size || dest.Hashes?.md5 !== prior.md5) throw Error("Conflict");
	return { ...prior, fileId: dest.ID };
}
function previous(row) {
	const file = path.join(root, "C" + id(row.course) + "-L" + id(row.lesson) + ".json");
	if (!fs.existsSync(file)) return null;
	return JSON.parse(fs.readFileSync(file, "utf8"));
}
async function verifiedVideo(row) {
	const prior = previous(row);
	if (!prior) return null;
	if (prior.row.chapter !== row.chapter || prior.row.quality !== row.quality || !prior.video) return null;
	const dest = await stat(directory(row) + "/" + mediaName(row));
	if (!dest) return null;
	if (dest.Size !== prior.video.size || dest.Hashes?.md5 !== prior.video.md5) throw Error("Conflict");
	return { ...prior.video, fileId: dest.ID };
}
module.exports = {
	prepareNames,
	mediaName,
	verifiedResource,
	previous,
	verifiedVideo,
	inventory,
	transfer,
	root,
	save,
	directory,
	id,
	run,
	stat,
};
