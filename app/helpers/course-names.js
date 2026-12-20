"use strict";
const sanitize = require("sanitize-filename");
function clean(text) {
	return (
		sanitize(
			String(text)
				.normalize("NFC")
				.replace(/[:/\\|]+/g, " – ")
				.replace(/\s+/g, " ")
				.trim()
		) || "Bài học"
	);
}
function names(title, curriculum) {
	const pad = (value) => String(value).padStart(2, "0");
	let chapter = 0,
		lesson = 0,
		section;
	const result = { course: clean(title), sections: {}, lessons: {} };
	for (const item of curriculum) {
		if (item.kind === "chapter") {
			section = "Chương " + pad(++chapter) + " · " + clean(item.title);
			result.sections[item.id] = section;
		} else {
			const name = "Bài " + pad(++lesson) + " · " + clean(item.title);
			const files = {};
			let count = 0;
			for (const f of item.files || []) if (f.available) files[f.id] = ++count;
			result.lessons[item.id] = { section: section || "Bài học", name, files };
		}
	}
	return result;
}
module.exports = { names, clean };
