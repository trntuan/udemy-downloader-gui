"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loginOrigin, signedIn, requestJson } = require("../app/core/sign-in");
const Service = require("../app/core/services/udemy.service");

test("uses the selected organization and rejects unrelated origins", () => {
	assert.equal(loginOrigin("team-7"), "https://team-7.udemy.com");
	assert.equal(loginOrigin("www"), "https://www.udemy.com");
	for (const label of ["", "example.org", "company@other", "team.udemy.com", null]) {
		assert.throws(() => loginOrigin(label));
	}
});

test("an intermediate response is not a confirmed sign-in", () => {
	for (const header of [undefined, {}, {isLoggedIn: false}, {isLoggedIn: true}, {isLoggedIn: "false", user: {}}]) {
		assert.equal(signedIn({header}), false);
	}
	assert.equal(signedIn({header: {isLoggedIn: true, user: {id: 1}}}), true);
});

test("session requests remain within the selected API and do not follow redirects", async () => {
	const origin = loginOrigin("team");
	let count = 0;
	const session = { async fetch(url, options) {
		count++;
		assert.equal(options.credentials, "include");
		assert.equal(options.redirect, "error");
		assert.equal(options.headers.Authorization, undefined);
		return Response.json({ results: [] });
	}};
	for (const url of ["https://other.udemy.com/api-2.0/me", origin + "/account", origin + "/api-2.0/../settings"]) {
		await assert.rejects(requestJson(session, origin, url), /destination/);
	}
	const service = new Service("team", 30000, url => requestJson(session, origin, url));
	assert.deepEqual(await service.fetchCourses(), { results: [] });
	await service.fetchLoadMore(origin + "/api-2.0/users/me/subscribed-courses?page=2");
	assert.equal(count, 2);
});

test("HTTP failures preserve the status without echoing the body", async () => {
	const origin = loginOrigin("team");
	for (const status of [401, 403, 503]) {
		const session = { fetch: async () => new Response("private", {status}) };
		await assert.rejects(requestJson(session, origin, origin + "/api-2.0/test"), {status, message: "Udemy HTTP " + status});
	}
});

test("SSO stays open during redirects, reuses a confirmed session and clears it on logout", async t => {
	const { EventEmitter } = require("node:events");
	const { installSignIn } = require("../app/core/sign-in");
	t.mock.timers.enable({apis: ["setTimeout"]});
	const handlers = {};
	const owner = new EventEmitter();
	owner.mainFrame = {url: "file:///local-ui"};
	const event = {sender: owner, senderFrame: owner.mainFrame};
	const origin = loginOrigin("team");
	let popup, target = origin, confirmed = false, cleared = 0, checks = 0;
	const isolated = {
		async clearStorageData() { cleared++; },
		async fetch() {
			checks++;
			return Response.json({header: {isLoggedIn: confirmed, user: {id: 1}}});
		},
	};
	class Window extends EventEmitter {
		static fromWebContents() { return {getSize: () => [700,700]}; }
		constructor() {
			super();
			popup = this;
			this.webContents = Object.assign(new EventEmitter(), {getURL: () => target, isDestroyed: () => this.closed});
		}
		async loadURL() { this.webContents.emit("did-finish-load"); }
		destroy() { this.closed = true; this.emit("closed"); }
	}
	installSignIn({
		ipcMain: {handle: (key, cb) => { handlers[key] = cb; }},
		session: {fromPartition: name => {assert.equal(name,"persist:udeler-team"); return isolated;}}, BrowserWindow: Window,
	}, owner.mainFrame.url);
	async function tick() {
		t.mock.timers.tick(2000);
		await new Promise(resolve => setImmediate(resolve));
	}
	const login = handlers["udemy:login"](event, "team");
	await tick();
	assert.equal(checks, 1);
	assert.ok(!popup.closed);
	target = "https://identity.example.com/";
	popup.webContents.emit("did-finish-load");
	await tick();
	assert.equal(checks, 1);
	confirmed = true;
	target = origin + "/organization/home/";
	popup.webContents.emit("did-finish-load");
	await tick();
	assert.ok(signedIn((await login).profile));
	assert.equal(cleared, 0);
	const read = () => handlers["udemy:read"](event, origin + "/api-2.0/test");
	assert.ok((await read()).data);
	await handlers["udemy:logout"](event);
	assert.equal(cleared, 1);
	assert.equal((await read()).status, 401);
	const cancel = handlers["udemy:login"](event, "team");
	popup.destroy();
	await tick();
	assert.deepEqual(await cancel, {cancelled: true});
	assert.equal(cleared, 1);
	assert.ok(signedIn((await handlers["udemy:restore"](event, "team")).profile));
	owner.emit("destroyed");
	assert.equal(cleared, 1);
	assert.equal((await read()).status, 401);
	confirmed = false;
	assert.deepEqual(await handlers["udemy:restore"](event, "team"), {});
});
