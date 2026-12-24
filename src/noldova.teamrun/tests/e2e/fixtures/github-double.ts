/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, existsSync } from "node:fs";
import path from "node:path";

import { preloadRuntime } from "./runtime-preload.ts";

const code = process.env["TEAMRUN_GITHUB_DOUBLE_CODE"];
const log = process.env["TEAMRUN_GITHUB_DOUBLE_LOG"];
const gitHubHosts: ReadonlySet<string> = new Set(["github.com", "api.github.com"]);
const loopbackHosts: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);
const webProtocols: ReadonlySet<string> = new Set(["http:", "https:", "ws:", "wss:"]);
const deviceCodeUrl = "https://github.com/login/device/code";
const accessTokenUrl = "https://github.com/login/oauth/access_token";
const verificationUri = process.env["TEAMRUN_GITHUB_DOUBLE_VERIFICATION"] ?? "https://github.com/login/device";
const userUrl = "https://api.github.com/user";
const login = "octo-e2e";
const daysAgo = (days: number, later: number = 0): string => {
  const now = new Date();
  return new Date(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days).getTime() + later).toISOString();
};
const author = { login, avatar_url: null, html_url: "https://github.com/octo-e2e" };
const items: ReadonlyMap<string, unknown> = new Map<string, unknown>([
  ["https://api.github.com/repos/octocat/hello-world/issues/7", {
    state: "open", state_reason: null, title: "Add a README", html_url: "https://github.com/octocat/hello-world/issues/7",
    created_at: daysAgo(5), comments: 3, user: author }],
  ["https://api.github.com/repos/octocat/hello-world/issues/42", {
    state: "open", state_reason: null, title: "Fix the greeting", html_url: "https://github.com/octocat/hello-world/pull/42",
    created_at: daysAgo(4), comments: 2, user: author, pull_request: {} }],
  ["https://api.github.com/repos/octocat/hello-world/pulls/42", {
    state: "open", merged_at: null, draft: false, title: "Fix the greeting", html_url: "https://github.com/octocat/hello-world/pull/42",
    created_at: daysAgo(4), comments: 2, user: author, additions: 12, deletions: 3, changed_files: 2,
    head: { ref: "fix-greeting", sha: "4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b" }, base: { ref: "main" } }],
  ["https://api.github.com/repos/octocat/hello-world/actions/runs/9001", {
    name: "CI", status: "completed", conclusion: "success", html_url: "https://github.com/octocat/hello-world/actions/runs/9001", actor: author,
    head_branch: "fix-greeting", head_sha: "4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b", run_started_at: daysAgo(3),
    updated_at: daysAgo(3, 252_000) }],
  ["https://api.github.com/repos/octocat/hello-world/actions/runs/9001/jobs?per_page=100", { total_count: 2, jobs: [
    { name: "build", status: "completed", conclusion: "success", html_url: "https://github.com/octocat/hello-world/actions/runs/9001/job/1" },
    { name: "test", status: "completed", conclusion: "success", html_url: "https://github.com/octocat/hello-world/actions/runs/9001/job/2" }] }],
  ["https://api.github.com/repos/octocat/hello-world/commits/4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b", {
    sha: "4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b", html_url: "https://github.com/octocat/hello-world/commit/4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b",
    commit: { message: "Fix the greeting\n\nSay hello to the person by name.", author: { name: "Octo E2E", date: daysAgo(3) } }, author,
    stats: { additions: 12, deletions: 3 }, files: [{ filename: "src/greeting.ts" }, { filename: "tests/greeting.test.ts" }] }],
  ["https://api.github.com/repos/octocat/hello-world/branches/fix-greeting", {
    name: "fix-greeting", commit: { sha: "4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b", author,
      commit: { message: "Fix the greeting\n\nSay hello to the person by name.", author: { name: "Octo E2E", date: daysAgo(3) } } } }],
  ["https://api.github.com/repos/octocat/hello-world/pulls?head=octocat%3Afix-greeting&state=open&per_page=100", [{
    number: 42, title: "Fix the greeting", html_url: "https://github.com/octocat/hello-world/pull/42",
    head: { ref: "fix-greeting", sha: "4f6c1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b", repo: { full_name: "octocat/hello-world" } },
    base: { ref: "main", repo: { full_name: "octocat/hello-world", default_branch: "main" } } }]]
]);
const realFetch = globalThis.fetch;

const answer = (status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

const urlOf = (input: RequestInfo | URL): string => Object.isString(input) ? input : "href" in input ? input.href : input.url;

const methodOf = (input: RequestInfo | URL, init: RequestInit | undefined): string =>
  init?.method ?? (Object.isString(input) || "href" in input ? "GET" : input.method);

const processName = (): string => process.type ?? (process.env["ELECTRON_RUN_AS_NODE"] === "1" ? "runtime" : "node");

const preload = `--require "${import.meta.filename.split(path.sep).join("/")}"`;
const inherited = process.env["NODE_OPTIONS"] ?? "";

if (!Object.isUndefined(code) && !Object.isUndefined(log)) {
  const isApproved = (): boolean => existsSync(`${log}.approved`);
  if (!inherited.includes(preload))
    process.env["NODE_OPTIONS"] = inherited === "" ? preload : `${inherited} ${preload}`;
  preloadRuntime(import.meta.filename);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(urlOf(input));
    const request = `${methodOf(input, init)} ${url.href}`;
    if (!webProtocols.has(url.protocol) || loopbackHosts.has(url.hostname))
      return realFetch(input, init);
    if (!gitHubHosts.has(url.hostname)) {
      appendFileSync(log, `refused ${request}\n`);
      throw new TypeError(`The GitHub double refused ${request}: an end-to-end spec reaches no host but loopback.`);
    }
    appendFileSync(log, `answered ${request}\n`);
    if (url.href === deviceCodeUrl)
      return answer(200, { device_code: "e2e-device-code", user_code: code, verification_uri: verificationUri, expires_in: 900, interval: 1 });
    if (url.href === accessTokenUrl)
      return answer(200, isApproved() ? { access_token: "e2e-double-token", token_type: "bearer", scope: "repo" } : { error: "authorization_pending" });
    if (url.href === userUrl && isApproved())
      return answer(200, { login, name: "Octo E2E", avatar_url: "https://avatars.example.invalid/u/1" }, { "x-oauth-scopes": "repo" });
    const item = items.get(url.href);
    if (!Object.isUndefined(item) && isApproved())
      return answer(200, item);
    return answer(401, { message: "Bad credentials" });
  };
  appendFileSync(log, `loaded ${processName()}\n`);
}
