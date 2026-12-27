"use strict";
const { Queue } = require("./queue");
const { execute } = require("./runner");
const q = new Queue();
const job = q.claim(Number(process.argv.at(-1)));
if (job) execute(q, job).finally(() => q.close());
else q.close();
