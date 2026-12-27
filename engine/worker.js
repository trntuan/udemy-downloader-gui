"use strict";
const { Queue } = require("./queue");
const { execute, pick } = require("./runner");
const { requestJson, loginOrigin, signedIn } = require("../app/core/sign-in");
const Service = require("../app/core/services/udemy.service");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
process.umask(0o077);
async function connect(org) {
	const { session } = require("electron");
	const origin = loginOrigin(org);
	const browser = session.fromPartition("persist:udeler-" + org, { cache: false });
	const read = async (url, t) => {
		try {
			return await requestJson(browser, origin, url.replace("page_size=200", "page_size=40"), Math.max(t || 0, 90000));
		} catch (e) {
			e.response = { status: e.status };
			throw e;
		}
	};
	const profile = await read(origin + "/api-2.0/contexts/me/?header=True");
	if (!signedIn(profile)) throw Object.assign(Error("login"), { status: 401 });
	const user = profile.header.user;
	return {
		service: new Service(org, 90000, read),
		read,
		subscriber: !!(user.enableLabsInPersonalPlan || user.consumer_subscription_active),
	};
}
async function main() {
	const q = new Queue();
	if (process.versions.electron) {
		const { app, powerSaveBlocker } = require("electron");
		app.setName(require("../package.json").name);
		app.setPath("userData", path.join(app.getPath("appData"), app.name));
		app.dock?.hide();
		await app.whenReady();
		const job = q.claim(Number(process.argv.at(-1)));
		if (job) {
			const token = powerSaveBlocker.start("prevent-app-suspension");
			try {
				await execute(q, job, connect);
			} finally {
				powerSaveBlocker.stop(token);
			}
		}
		q.close();
		app.quit();
		return;
	}
	// launchd serializes this entry point. A new process owns any interrupted job.
	q.recover();
	let candidate;
	while ((candidate = pick(q))) {
		const env = { ...process.env, GDRIVE_REMOTE: candidate.remote };
		const bin = candidate.kind === "verify" ? process.execPath : require("electron");
		const file = candidate.kind === "verify" ? path.join(__dirname, "verify-job.js") : __filename;
		const result = spawnSync(bin, [file, String(candidate.id)], { env, stdio: "ignore" });
		if (result.status !== 0) {
			const failed = q.list().find((j) => j.id === candidate.id);
			if (failed?.state === "running") q.finish(candidate.id, failed.attempts >= 4 ? "failed" : "retry", "worker-interrupted", 60000);
			break;
		}
		if (q.next()?.id === candidate.id) break;
	}
	q.close();
}
main().catch(() => {
	if (process.versions.electron) require("electron").app.exit(1);
	else process.exitCode = 1;
});
