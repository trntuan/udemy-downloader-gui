"use strict";
const fs = require("node:fs"),
	path = require("node:path"),
	os = require("node:os");
const { execFileSync, spawnSync } = require("node:child_process");
const { Queue, label, home } = require("./queue");
process.umask(0o077);
if (process.platform !== "darwin") throw Error("macOS only");
const domain = "gui/" + process.getuid();
const bin = path.join(os.homedir(), ".local", "bin");
const agents = path.join(os.homedir(), "Library", "LaunchAgents");
const tool = path.join(bin, "udemy"),
	agent = path.join(agents, label + ".plist");
const project = path.dirname(__dirname);
const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const run = (...args) => execFileSync("/bin/launchctl", args, { stdio: "inherit" });
const loaded = () => spawnSync("/bin/launchctl", ["print", domain + "/" + label], { stdio: "ignore" }).status === 0;
const marker = "udeler-queue-launcher";
if (fs.existsSync(tool) && !fs.readFileSync(tool, "utf8").includes(marker)) throw Error("Existing udemy executable");
if (fs.existsSync(agent) && !fs.readFileSync(agent, "utf8").includes(marker)) throw Error("Existing launch agent");
const q = new Queue();
if (q.list().some((r) => r.state === "running")) throw Error("Wait for active transfer");
q.close();
if (process.argv.includes("--remove")) {
	if (loaded()) run("bootout", domain + "/" + label);
	for (const p of [agent, tool]) if (fs.existsSync(p)) fs.unlinkSync(p);
	process.exit(0);
}
const rclone = execFileSync("/usr/bin/which", ["rclone"], { encoding: "utf8" }).trim();
if (!fs.existsSync(require("electron"))) throw Error("Install dependencies first");
const envPath = [path.dirname(process.execPath), path.dirname(rclone), "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":");
fs.mkdirSync(bin, { recursive: true });
fs.mkdirSync(agents, { recursive: true });
fs.writeFileSync(
	tool,
	`#!/bin/zsh
# ${marker}
export PATH=${quote(envPath)}:"$PATH"
exec ${quote(process.execPath)} --disable-warning=ExperimentalWarning ${quote(path.join(__dirname, "cli.js"))} "$@"
`,
	{ mode: 0o700 }
);
fs.writeFileSync(
	agent,
	`<?xml version="1.0" encoding="UTF-8"?>
<!-- ${marker} -->
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array><string>${escape(process.execPath)}</string><string>--disable-warning=ExperimentalWarning</string><string>${escape(path.join(__dirname, "worker.js"))}</string></array>
<key>WorkingDirectory</key><string>${escape(project)}</string>
<key>RunAtLoad</key><true/>
<key>StartInterval</key><integer>30</integer>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${escape(envPath)}</string></dict>
<key>ProcessType</key><string>Background</string>
</dict></plist>`
);
execFileSync("/usr/bin/plutil", ["-lint", agent]);
if (loaded()) run("bootout", domain + "/" + label);
run("bootstrap", domain, agent);
console.log({ tool, agent, home });
