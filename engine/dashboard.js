"use strict";
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const cli = path.join(app.getPath("home"), ".local", "bin", "udemy");
const run = require("node:util").promisify(require("node:child_process").execFile);
app.setName("Udeler Queue");
app.setPath("userData", path.join(app.getPath("appData"), "Udeler", "dashboard"));
const page = path.join(__dirname, "ui", "index.html");
let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on("second-instance", () => {
		win?.show();
		win?.focus();
	});
	app.on("window-all-closed", () => app.quit());
	app.whenReady().then(async () => {
		win = new BrowserWindow({
			width: 910,
			height: 775,
			minWidth: 600,
			minHeight: 510,
			show: false,
			webPreferences: { preload: path.join(__dirname, "ui", "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false },
		});
		win.webContents.on("will-navigate", (e) => e.preventDefault());
		win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
		ipcMain.handle("queue", async (event, cmd, id, minutes) => {
			if (event.senderFrame !== win.webContents.mainFrame || event.senderFrame.url !== pathToFileURL(page).href)
				throw Error("Untrusted frame");
			if (cmd === "login") {
				const env = { ...process.env };
				delete env.UDELER_COURSE_TITLE;
				const child = require("node:child_process").spawn(path.join(__dirname, "..", "Udeler Drive.command"), [], {
					detached: true,
					stdio: "ignore",
					env,
				});
				child.unref();
				return { opened: true };
			}
			const args = [cmd];
			if (["open", "verify", "download", "cancel"].includes(cmd)) {
				if (!/^[1-9]\d*$/.test(String(id))) throw Error("Invalid id");
				args.push(cmd === "cancel" ? "--job" : "--course", String(id));
				if (cmd === "verify") args.push("--queue");
				if (cmd === "download") {
					if (![0, 5, 15, 30, 60].includes(minutes)) throw Error("Invalid delay");
					args.push("--delay", String(minutes));
				}
			} else if (cmd === "list") args.push("--online");
			else if (!["sync", "status", "pause", "resume"].includes(cmd)) throw Error("Invalid command");
			try {
				return JSON.parse((await run(cli, [...args, "--json"], { timeout: 20000, maxBuffer: 8 * 1024 ** 2 })).stdout);
			} catch (e) {
				try {
					return JSON.parse(e.stderr);
				} catch {
					return { error: "Chưa gọi được engine. Kiểm tra udemy doctor." };
				}
			}
		});
		await win.loadFile(page);
		if (process.argv.includes("--check")) {
			const result = await win.webContents.executeJavaScript(
				'window.ready.then(()=>({courses:document.querySelectorAll("option[data-course]").length, rows:document.querySelectorAll("article").length}))'
			);
			console.log(JSON.stringify(result));
			app.exit(result.courses ? 0 : 1);
		} else win.show();
	});
}
