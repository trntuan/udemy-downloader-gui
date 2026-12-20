"use strict";


const Gettings = require("./helpers/settings.js");
const { version: appVersion, vars: pkgVars } = require("../package.json");

const localeMeta = require("./locale/meta.json");
let localeJson;

function translate(text) {
	const language = Gettings.language;

	if (language == "English") {
		return text;
	} else {
		try {
			if (!localeJson) {
				localeJson = require(`./locale/${localeMeta[language]}`);
			}

			return localeJson[text] || text;
		} catch (e) {
			console.error(e);
			return text;
		}
	}
}

function translateWrite(text) {
	document.write(translate(text));
}

function urlDonate() {
	return `${pkgVars.urlDonate}&item_name=${translate("Udeler is free and without any ads. If you appreciate that, please consider donating to the Developer.").replace(" ", "+")}`;
}
