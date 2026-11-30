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
    return answer(401, { message: "Bad credentials" });
  };
  appendFileSync(log, `loaded ${processName()}\n`);
}
