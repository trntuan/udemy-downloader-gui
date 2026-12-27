const test = require("node:test");
const assert = require("node:assert/strict");
const { duration, estimate } = require("../app/helpers/transfer-time");
const { batch } = require("../app/helpers/course-batch");
test("countdown and per-stage estimates use only completed items", () => {
	assert.equal(duration(300), "00:05:00");
	assert.equal(duration(-1), "00:00:00");
	assert.equal(duration(3602), "01:00:02");
	assert.match(estimate({ state: "resources", savedFiles: 1 }, 25), /đo tốc độ/);
	assert.match(estimate({ state: "resources", savedFiles: 3, resources: 9, resourceErrors: 0 }, 90), /3 phút/);
	assert.match(estimate({ state: "transferring", done: 3, eligible: 8, failed: 1 }, 180), /4 phút/);
	assert.equal(estimate({ state: "verified" }, 50), "");
});
test("course card uses its own id even for duplicate titles", async () => {
	const steps = [];
	const service = {
		async fetchCourseContent(id) {
			assert.equal(id, "42");
			return { results: [] };
		},
	};
	await batch(service, false, (r) => steps.push(r.state), { id: String, save() {} }, "Course", { id: 42 });
	assert.deepEqual(steps, ["searching", "inventory", "empty"]);
});
