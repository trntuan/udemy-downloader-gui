"use strict";
const { batch } = require("../app/helpers/course-batch");
const drive = require("../app/helpers/direct-drive");
const { verify } = require("../app/helpers/verify-course");
const { legacy } = require("./runtime");
const { home } = require("./queue");
const path = require("node:path"),
	fs = require("node:fs");
async function execute(queue, job, connect, api = drive, audit = verify) {
	let latest = {},
		phaseTime = Date.now();
	const progress = (r) => {
		if (r.state !== latest.state) phaseTime = Date.now();
		latest = r;
		queue.progress(job.id, { ...r, eta: require("../app/helpers/transfer-time").estimate(r, (Date.now() - phaseTime) / 1000) });
	};
	function retry(reason) {
		if (job.attempts >= 4) queue.finish(job.id, "failed", reason);
		else queue.finish(job.id, "retry", reason, 30000 * 2 ** (job.attempts - 1));
	}
	try {
		if (job.kind === "verify") {
			const result = await audit(job.course);
			progress(result);
			queue.finish(job.id, result.issues.length ? "partial" : "verified");
			return;
		}
		const { service, read, subscriber } = await connect(job.org);
		if (job.kind === "sync") {
			const first = await service.fetchCourses(50, subscriber);
			const courses = new Map();
			const add = (page) => {
				for (const c of page.results) courses.set(api.id(c.id), { course: String(c.id), title: c.title || c.name });
			};
			add(first);
			const pending = [first.next].flat().filter(Boolean),
				seen = new Set();
			while (pending.length) {
				if (queue.paused) {
					queue.finish(job.id, "waiting");
					return;
				}
				const url = pending.shift();
				if (seen.has(url)) continue;
				seen.add(url);
				const page = await service.fetchLoadMore(url);
				add(page);
				if (page.next) pending.push(page.next);
			}
			const target = path.join(home, "catalog-" + job.org + ".json");
			fs.writeFileSync(target + ".tmp", JSON.stringify([...courses.values()]), { mode: 0o600 });
			fs.renameSync(target + ".tmp", target);
			progress({ count: courses.size });
			queue.finish(job.id, "verified");
			return;
		}
		const info = await read(service.urlBase + "/api-2.0/courses/" + job.course + "/?fields[course]=id,title,url");
		if (String(info.id) !== job.course || !info.title) {
			queue.finish(job.id, "failed", "course-mismatch");
			return;
		}
		const adapter = {
			...api,
			shouldPause: () => queue.paused,
			save: (name, data) => {
				if (name !== "course-batch") api.save(name, data);
			},
		};
		await batch(service, subscriber, progress, adapter, info.title, info);
		if (latest.state === "paused") {
			queue.finish(job.id, "waiting");
			return;
		}
		if (latest.http === 401 || latest.http === 403) {
			queue.finish(job.id, "login", "sign-in-required");
			return;
		}
		if (latest.state === "error" || latest.failed || latest.resourceErrors || latest.missingCaptions) {
			retry("transfer-failed");
			return;
		}
		if (latest.state === "verified") {
			const result = await audit(job.course);
			progress({ ...latest, audit: result });
			if (result.issues.length) {
				queue.finish(job.id, "partial", "audit-mismatch");
				return;
			}
		}
		queue.finish(job.id, ["partial", "verified"].includes(latest.state) ? latest.state : "failed");
	} catch (error) {
		const status = error.status || error.response?.status;
		if ([401, 403].includes(status)) queue.finish(job.id, "login", "sign-in-required");
		else if (status === 404) queue.finish(job.id, "failed", "course-not-found");
		else retry(status ? "http-" + status : "connection-or-storage");
	}
}
function pick(q) {
	const candidate = q.next();
	if (!candidate) return;
	if (candidate.kind === "download" && legacy().some((r) => String(r.course) === candidate.course && Date.now() - r.updated < 1800000))
		return;
	return candidate;
}
module.exports = { execute, pick };
