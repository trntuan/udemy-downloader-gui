"use strict";

// Accept an organization label or its HTTPS home page. Never forward the pasted path or query.
module.exports = function organization(input) {
	const value = input.trim().toLowerCase();
	const match = /^(?:https:\/\/)?([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.udemy\.com(?:[/?#].*)?$/.exec(value);
	const label = match ? match[1] : value;
	return label !== "www" && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label) ? label : null;
};
