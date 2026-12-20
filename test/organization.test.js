const test = require("node:test");
const assert = require("node:assert/strict");
const organization = require("../app/helpers/organization");

test("accepts business names and full organization links", () => {
	for (const value of [" team-7 ", "TEAM-7.udemy.com", "https://TEAM-7.udemy.com/organization/home/?ref=demo#home"]) {
		assert.equal(organization(value), "team-7");
	}
});
test("rejects personal accounts, invalid labels and unrelated hosts", () => {
	for (const value of ["", "www", "www.udemy.com", "-oops", "bad-", "a".repeat(64), "user@team.udemy.com", "https://team.udemy.com.example.org", "http://team.udemy.com", "a/b", "team.udemy.com:9000"]) {
		assert.equal(organization(value), null);
	}
});
