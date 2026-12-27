"use strict";
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const home = path.join(require("node:os").homedir(), "Library", "Application Support", "Udeler", "engine");
const label = "local.udeler.queue";
class Queue {
	constructor(root = home) {
		fs.mkdirSync(root, { recursive: true, mode: 0o700 });
		this.db = new DatabaseSync(path.join(root, "queue.sqlite"));
		this.db.exec(`PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS jobs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, course TEXT, org TEXT, remote TEXT, state TEXT, due INTEGER, created INTEGER, updated INTEGER, attempts INTEGER DEFAULT 0, report TEXT DEFAULT '{}', error TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS pending ON jobs(kind,course) WHERE state IN ('waiting','running','retry','login');
 CREATE TABLE IF NOT EXISTS control (key TEXT PRIMARY KEY, value INTEGER);
 INSERT OR IGNORE INTO control VALUES ('pause',0);`);
	}
	get paused() {
		return !!this.db.prepare("SELECT value FROM control WHERE key='pause'").get().value;
	}
	pause(value) {
		this.db.prepare("UPDATE control SET value=? WHERE key='pause'").run(+value);
	}
	add(kind, course, org, remote, delay = 0) {
		const now = Date.now();
		if (
			!["sync", "download", "verify"].includes(kind) ||
			!/^\d+$/.test(course) ||
			!/^[\w-]+$/.test(remote) ||
			!Number.isSafeInteger(delay) ||
			delay < 0 ||
			!Number.isSafeInteger(now + delay)
		)
			throw Error("Invalid job");
		const res = this.db
			.prepare("INSERT OR IGNORE INTO jobs(kind,course,org,remote,state,due,created,updated) VALUES(?,?,?,?,'waiting',?,?,?)")
			.run(kind, course, org, remote, now + delay, now, now);
		if (res.changes) return { id: res.lastInsertRowid, added: true };
		return {
			...this.db
				.prepare("SELECT id,state FROM jobs WHERE kind=? AND course=? AND state IN ('waiting','running','retry','login')")
				.get(kind, course),
			added: false,
		};
	}
	list() {
		return this.db
			.prepare("SELECT * FROM jobs ORDER BY state IN ('waiting','running','retry','login') DESC, id DESC LIMIT 100")
			.all()
			.map((r) => ({ ...r, report: JSON.parse(r.report) }));
	}
	recover() {
		this.db.prepare("UPDATE jobs SET state='waiting',updated=? WHERE state='running'").run(Date.now());
	}
	next(now = Date.now()) {
		if (this.paused) return;
		return this.db.prepare("SELECT * FROM jobs WHERE state IN ('waiting','retry') AND due<=? ORDER BY due,id LIMIT 1").get(now);
	}
	claim(id) {
		return this.db
			.prepare(
				"UPDATE jobs SET state='running',attempts=attempts+1,error=NULL,updated=? WHERE id=? AND state IN ('waiting','retry') AND due<=? AND (SELECT value FROM control WHERE key='pause')=0 AND NOT EXISTS(SELECT 1 FROM jobs WHERE state='running') RETURNING *"
			)
			.get(Date.now(), id, Date.now());
	}
	progress(id, report) {
		this.db.prepare("UPDATE jobs SET report=?, updated=? WHERE id=? AND state='running'").run(JSON.stringify(report), Date.now(), id);
	}
	finish(id, state, error = null, delay = 0) {
		this.db
			.prepare(
				"UPDATE jobs SET state=?,error=?,due=?,updated=?,attempts=CASE WHEN ?='waiting' THEN max(0,attempts-1) ELSE attempts END WHERE id=? AND state='running'"
			)
			.run(state, error, Date.now() + delay, Date.now(), state, id);
	}
	resume() {
		this.pause(false);
		this.db.prepare("UPDATE jobs SET state='waiting',attempts=0,due=? WHERE state='login'").run(Date.now());
	}
	cancel(id) {
		return this.db
			.prepare("UPDATE jobs SET state='cancelled',updated=? WHERE id=? AND state IN ('waiting','retry','login')")
			.run(Date.now(), id).changes;
	}
	close() {
		this.db.close();
	}
}
module.exports = { Queue, home, label };
