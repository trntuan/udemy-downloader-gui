"use strict";

const organization = require("../helpers/organization");

function loginOrigin(label) {
	if (typeof label !== "string" || (label !== "www" && organization(label) !== label)) {
		throw new Error("Invalid organization");
	}
	return "https://" + label + ".udemy.com";
}

function signedIn(profile) {
	const header = profile?.header;
	return header?.isLoggedIn === true && !!header.user && typeof header.user === "object";
}

// Use Chromium's own cookie store. Only the selected organization's JSON API is accessible.
async function requestJson(session, origin, url, timeout = 30000) {
	const target = new URL(url);
	if (target.origin !== origin || !target.pathname.startsWith("/api-2.0/") || target.username || target.password) {
		throw new Error("Unexpected API destination");
	}
	const response = await session.fetch(target.href, {
		credentials: "include",
		redirect: "error",
		cache: "no-store",
		headers: { Accept: "application/json" },
		signal: AbortSignal.timeout(timeout),
	});
	if (!response.ok) throw Object.assign(new Error("Udemy HTTP " + response.status), { status: response.status });
	return response.json();
}

function installSignIn({ ipcMain, BrowserWindow, session }, mainPage) {
	let active;
	let pending;
	function trusted(event) {
		return event.senderFrame === event.sender.mainFrame && event.senderFrame?.url === mainPage;
	}
	function detach() {
		const previous = active;
		active = null;
		if (previous) {
			previous.owner.removeListener("destroyed", previous.cleanup);
			return previous.session;
		}
	}

	function partition(label) {
		return session.fromPartition("persist:udeler-" + label, {cache:false});
	}
	function attach(owner, origin, isolated) {
		detach();
		const current = {session:isolated, origin, owner};
		active = current;
		current.cleanup = () => { if (active === current) detach(); };
		owner.once("destroyed", current.cleanup);
		isolated.cookies?.flushStore().catch(() => {});
	}
	ipcMain.handle("udemy:restore", async (event,label) => {
		if (!trusted(event) || pending || active) return {};
		const origin = loginOrigin(label);
		const isolated = partition(label);
		try {
			const profile = await requestJson(isolated,origin,origin + "/api-2.0/contexts/me/?header=True",12000);
			if (!signedIn(profile) || pending || active || event.sender.isDestroyed?.() || !trusted(event)) return {};
			attach(event.sender,origin,isolated);
			return {profile};
		} catch { return {}; }
	});
	ipcMain.handle("udemy:logout", async event => {
		if (trusted(event) && active?.owner === event.sender) await detach().clearStorageData();
	});
	ipcMain.handle("udemy:read", async (event, url, timeout) => {
		if (!trusted(event) || active?.owner !== event.sender) return { status: 401 };
		try {
			const data = await requestJson(active.session, active.origin, url, timeout);
			return { data };
		} catch (error) {
			return { status: error.status || 0 };
		}
	});
	ipcMain.handle("udemy:login", async (event, label) => {
		if (!trusted(event) || pending) return { cancelled: true };
		const owner = event.sender;
		const origin = loginOrigin(label);
		const parent = BrowserWindow.fromWebContents(owner);
		const [width, height] = parent.getSize();
		const isolated = partition(label);
		const popup = new BrowserWindow({
			parent, modal: true, width: Math.max(550, width - 100), height: Math.max(535, height - 100),
			webPreferences: { session: isolated, sandbox: true, contextIsolation: true, nodeIntegration: false },
		});
		pending = popup;
		const page = popup.webContents;
		const start = label === "www" ? origin + "/join/login-popup" : origin;
		return new Promise(resolve => {
			let timer, result, generation = 0;
			let leftOrganization = false;
			const stop = () => {
				generation++;
				clearTimeout(timer);
			};
			popup.once("closed", () => {
				stop();
				pending = null;

				resolve(result || { cancelled: true });
			});
			const finish = profile => {
				attach(owner, origin, isolated);
				result = { profile };
				popup.destroy();
			};
			async function verify(id, attempt = 0) {
				if (generation !== id || page.isDestroyed()) return;
				let failure = "";
				try {
					const profile = await requestJson(isolated, origin, origin + "/api-2.0/contexts/me/?header=True", 12000);
					if (generation !== id || page.isDestroyed()) return;
					if (signedIn(profile)) return finish(profile);
					if (profile?.header?.isLoggedIn !== false) failure = "Unexpected Udemy response";
				} catch (error) {
					failure = error.status ? "Udemy HTTP " + error.status : "Could not verify sign-in";
				}
				if (generation !== id || page.isDestroyed()) return;
				if (attempt < 2) {
					timer = setTimeout(() => verify(id, attempt + 1), 1800 * (attempt + 1));
				} else if (failure || leftOrganization) {
					popup.setTitle((failure || "Sign-in not confirmed") + " — Reload to retry");
				}
			}
			function schedule() {
				stop();
				const url = new URL(page.getURL());
				if (url.origin !== origin) {
					leftOrganization = true;
					return;
				}
				const id = generation;
				timer = setTimeout(() => verify(id), 550);
			}
			page.on("did-start-navigation", details => {
				if (details.isMainFrame) stop();
			});
			page.on("did-finish-load", schedule);
			page.on("did-navigate-in-page", (_, _url, main) => { if (main) schedule(); });
			page.on("did-fail-load", (_, code, _reason, _url, main) => {
				if (main && code !== -3) popup.setTitle("Sign-in page unavailable (" + code + ") — Reload to retry");
			});
			popup.on("focus", () => { if (page.getURL() && !page.isLoading()) schedule(); });
			popup.loadURL(start).catch(() => {});
		});
	});
}

module.exports = { installSignIn, requestJson, loginOrigin, signedIn };
