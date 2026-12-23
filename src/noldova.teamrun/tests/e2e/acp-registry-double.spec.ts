/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";
import { expect } from "playwright/test";

import { AntigravityFeedAddress } from "./fixtures/antigravity-feed-address.ts";
import { FilterListAddresses } from "./fixtures/filter-list-addresses.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

const DOUBLE: string = path.join(import.meta.dirname, "fixtures", "acp-registry-double.ts");
const REGISTRY: string = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";
const ICON: string = "https://cdn.agentclientprotocol.com/registry/v1/latest/e2e-registry-agent.svg";
const UNSERVED: string = "https://cdn.agentclientprotocol.com/registry/v1/latest/unlisted.svg";
const AGENT: string = "e2e-registry-agent";
const HOST: string = "cdn.agentclientprotocol.com";
const FETCH_SCRIPT: string = `fetch(${JSON.stringify(UNSERVED)}).then(() => console.log("fetched"), error => console.log(error.message))`;
const HTTPS_GET_SCRIPT: string = `require("node:https").get(${JSON.stringify(UNSERVED)}, () => console.log("got")).on("error", error => console.log(error.message))`;

const FEED: string = AntigravityFeedAddress.read();
const MANIFEST: string = `${FEED}linux_amd64.json`;
const UNSERVED_FEED: string = `${new URL(FEED).origin}/unlisted.json`;
const MANIFEST_SCRIPT: string = `fetch(${JSON.stringify(MANIFEST)}).then(t => t.json()).then(t => console.log([t.version, t.url, t.sha512.length].join(" ")))`;
const UNSERVED_FEED_SCRIPT: string = `fetch(${JSON.stringify(UNSERVED_FEED)}).then(() => console.log("fetched"), error => console.log(error.message))`;

const FILTER_DOWNLOADS: readonly string[] = [...FilterListAddresses.read(),
  "https://addons.mozilla.org/firefox/downloads/file/5316374/ublock_origin-1.77.4.xpi",
  "https://github.com/gorhill/uBlock/releases/download/1.77.4/uBlock0_1.77.4.firefox.signed.xpi"];
const FILTERS_SCRIPT: string = `Promise.all(${JSON.stringify(FILTER_DOWNLOADS)}.map(t => fetch(t).then(u => u.status))).then(t => console.log(t.join(" ")))`;

const FILTERS_GET_SCRIPT: string = `Promise.all(${JSON.stringify(FILTER_DOWNLOADS)}.map(t => new Promise((resolve, reject) => require("node:https").get(new URL(t), { headers: { "Accept-Encoding": "gzip" } }, u => resolve(u.statusCode)).on("error", reject)))).then(t => console.log(t.join(" ")))`;

const linesOf = (log: string): readonly string[] => readFileSync(log, "utf8").split(/\r?\n/).filter(t => t !== "");

const requestUnserved = (script: string, log: string): string => spawnSync(process.execPath, ["-r", DOUBLE, "-e", script],
  { encoding: "utf8", env: { ...process.env, TEAMRUN_ACP_REGISTRY_DOUBLE_LOG: log }, timeout: 30_000 }).stdout.trim();

test("serves the ACP registry and its icons to the app's runtime from the registry double", async ({ app }) => {
  const page = await app.startAsync();
  const providers = page.locator("nol-teamrun-providers-view");
  await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });

  await providers.getByRole("button", { name: "Add provider", exact: true }).click();
  await providers.getByRole("group", { name: "Provider type" }).locator("[data-kind='acp:agents']").click();
  const agent = page.getByRole("dialog").locator(`.nol-teamrun-acp-agent[data-agent="${AGENT}"]`);

  await expect(agent).toContainText("Registry double agent", { timeout: 60_000 });
  await expect(agent.locator(".nol-teamrun-acp-mark")).toBeVisible({ timeout: 30_000 });
  expect(linesOf(app.registryLog)).toEqual(expect.arrayContaining(["loaded browser", "loaded runtime", `answered GET ${REGISTRY}`, `answered GET ${ICON}`]));
  expect(TeamRunApp.liveRequestsOf(app.registryLog)).toEqual([]);
});

test("refuses a request to the live registry's host that it doesn't serve, by fetch or https.get, which the fixture's check then reports", async ({ app }, testInfo) => {
  const log = testInfo.outputPath("acp-registry.log");

  const fetched = requestUnserved(FETCH_SCRIPT, log);
  const got = requestUnserved(HTTPS_GET_SCRIPT, log);

  expect(fetched).toBe(`The ACP registry double refused GET ${UNSERVED}: an end-to-end spec reaches no live registry.`);
  expect(got).toBe(`The ACP registry double refused a TLS connection to ${HOST}: an end-to-end spec reaches no live registry.`);
  expect(TeamRunApp.liveRequestsOf(log)).toEqual([`GET ${UNSERVED}`, `TLS ${HOST}`]);
  expect(TeamRunApp.liveRequestsOf(app.registryLog)).toEqual([]);
});

test("answers the Antigravity feed's manifest at the address the app reads and refuses any other path on the feed's host", async ({ app }, testInfo) => {
  const log = testInfo.outputPath("antigravity-feed.log");

  const manifest = requestUnserved(MANIFEST_SCRIPT, log);
  const unserved = requestUnserved(UNSERVED_FEED_SCRIPT, log);

  expect(manifest).toBe(`1.5.28 ${new URL(FEED).origin}/1.5.28/linux_amd64.tar.gz 128`);
  expect(unserved).toBe(`The ACP registry double refused GET ${UNSERVED_FEED}: an end-to-end spec reaches no live registry.`);
  expect(linesOf(log)).toContain(`answered GET ${MANIFEST}`);
  expect(TeamRunApp.liveRequestsOf(log)).toEqual([`GET ${UNSERVED_FEED}`]);
  expect(TeamRunApp.liveRequestsOf(app.registryLog)).toEqual([]);
});

test("answers the browser's filter lists and scriptlets as unavailable, so no app under test downloads them", async ({ app }, testInfo) => {
  for (const [name, script] of [["fetch", FILTERS_SCRIPT], ["https-get", FILTERS_GET_SCRIPT]] as const) {
    const log = testInfo.outputPath(`filter-lists-${name}.log`);

    expect(requestUnserved(script, log)).toBe(FILTER_DOWNLOADS.map(() => "503").join(" "));

    expect(linesOf(log)).toEqual(expect.arrayContaining(FILTER_DOWNLOADS.map(t => `answered GET ${t}`)));
    expect(TeamRunApp.liveRequestsOf(log)).toEqual([]);
  }
  expect(TeamRunApp.liveRequestsOf(app.registryLog)).toEqual([]);
});

test("reads every filter list's address from Browser, or names the entry it can't read, so no new list goes unanswered", () => {
  const first = 'new FilterSource("First", "https://lists.example/first.txt", false)';
  const last = 'new FilterSource("Last", "https://lists.example/last.txt", false, true)';
  const listOf = (...entries: readonly string[]): string => `static filterSources = [\n    ${entries.join(",\n    ")}\n  ];`;

  expect(FilterListAddresses.addressesIn(listOf(first, last))).toEqual(["https://lists.example/first.txt", "https://lists.example/last.txt"]);
  for (const unread of ['new FilterSource("Second", Resources.secondList, false)',
    'new FilterSource("Second", `https://lists.example/second.txt`, false)', "...moreSources"])
    expect(() => FilterListAddresses.addressesIn(listOf(first, unread, last)), unread).toThrow(`can't be read: ${unread}`);
  expect(() => FilterListAddresses.addressesIn(listOf())).toThrow("is empty");
  expect(() => FilterListAddresses.addressesIn("static other = [];")).toThrow("name no filter lists");
});

test("fails a spec that passed its own checks once its run made a request the registry double refused", async ({ app }) => {
  test.fail(true, "the app fixture fails this spec after it ends, from the refused request in the app's own registry log; the spec's own checks pass");

  const got = requestUnserved(HTTPS_GET_SCRIPT, app.registryLog);

  expect(got).toBe(`The ACP registry double refused a TLS connection to ${HOST}: an end-to-end spec reaches no live registry.`);
  expect(TeamRunApp.liveRequestsOf(app.registryLog)).toEqual([`TLS ${HOST}`]);
});
