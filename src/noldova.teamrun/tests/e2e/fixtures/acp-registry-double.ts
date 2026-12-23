/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, readFileSync } from "node:fs";
import https from "node:https";
import net from "node:net";
import path from "node:path";
import { Duplex } from "node:stream";
import tls from "node:tls";

import type { IAcpRegistry } from "../interfaces/i-acp-registry.ts";
import { preloadRuntime } from "./runtime-preload.ts";

const log = process.env["TEAMRUN_ACP_REGISTRY_DOUBLE_LOG"];
const registryHost = "cdn.agentclientprotocol.com";
const registryUrl = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";
const antigravityFeedHost = "antigravity-cli-auto-updater-974169037036.us-central1.run.app";
const antigravityManifest = /^\/manifests\/([a-z0-9_]+)\.json$/u;
const antigravityVersion = "1.5.28";
const filterDownloads: readonly string[] = ["https://easylist.to/", "https://ublockorigin.github.io/uAssets/",
  "https://raw.githubusercontent.com/AdguardTeam/cname-trackers/", "https://addons.mozilla.org/firefox/downloads/",
  "https://github.com/gorhill/uBlock/releases/download/"];
const registry = readFileSync(path.join(import.meta.dirname, "acp-registry.json"), "utf8");
const icon = readFileSync(path.join(import.meta.dirname, "acp-registry-icon.svg"), "utf8");
const listed: IAcpRegistry = JSON.parse(registry);
const icons: ReadonlySet<string> = new Set(listed.agents.map(t => t.icon));
const realFetch = globalThis.fetch;
const realConnect = tls.connect;
const realGet = https.get;
const unavailable = "HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";

const urlOf = (input: RequestInfo | URL): string => Object.isString(input) ? input : "href" in input ? input.href : input.url;

const methodOf = (input: RequestInfo | URL, init: RequestInit | undefined): string =>
  init?.method ?? (Object.isString(input) || "href" in input ? "GET" : input.method);

const hostOf = (args: readonly unknown[]): unknown => {
  const options = args.find(t => Object.isObject(t)) ?? {};
  const named = "servername" in options ? options.servername : undefined;
  return named ?? ("host" in options ? options.host : undefined) ?? (Object.isString(args[1]) ? args[1] : undefined);
};

const processName = (): string => process.type ?? (process.env["ELECTRON_RUN_AS_NODE"] === "1" ? "runtime" : "node");

const preload = `--require "${import.meta.filename.split(path.sep).join("/")}"`;
const inherited = process.env["NODE_OPTIONS"] ?? "";

if (!Object.isUndefined(log)) {
  if (!inherited.includes(preload))
    process.env["NODE_OPTIONS"] = inherited === "" ? preload : `${inherited} ${preload}`;
  preloadRuntime(import.meta.filename);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(urlOf(input));
    const request = `${methodOf(input, init)} ${url.href}`;
    const manifest = antigravityManifest.exec(url.pathname);
    if (url.hostname === antigravityFeedHost && methodOf(input, init) === "GET" && !Object.isNull(manifest)) {
      appendFileSync(log, `answered ${request}\n`);
      return new Response(JSON.stringify({ version: antigravityVersion, url: `https://${antigravityFeedHost}/${antigravityVersion}/${manifest[1]}.tar.gz`,
        sha512: "0".repeat(128) }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (filterDownloads.some(t => url.href.startsWith(t))) {
      appendFileSync(log, `answered ${request}\n`);
      return new Response(null, { status: 503 });
    }
    if (url.hostname !== registryHost && url.hostname !== antigravityFeedHost)
      return realFetch(input, init);
    if (methodOf(input, init) === "GET" && url.href === registryUrl) {
      appendFileSync(log, `answered ${request}\n`);
      return new Response(registry, { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (methodOf(input, init) === "GET" && icons.has(url.href)) {
      appendFileSync(log, `answered ${request}\n`);
      return new Response(icon, { status: 200, headers: { "Content-Type": "image/svg+xml" } });
    }
    appendFileSync(log, `refused ${request}\n`);
    throw new TypeError(`The ACP registry double refused ${request}: an end-to-end spec reaches no live registry.`);
  };
  const connect = new Proxy(realConnect, {
    apply: (target, self, args) => {
      if (hostOf(args) !== registryHost)
        return Reflect.apply(target, self, args);
      appendFileSync(log, `refused TLS ${registryHost}\n`);
      const socket = new net.Socket();
      process.nextTick(() => socket.destroy(new Error(`The ACP registry double refused a TLS connection to ${registryHost}: an end-to-end spec reaches no live registry.`)));
      return socket;
    }
  });
  Object.defineProperty(tls, "connect", { value: connect, configurable: true, writable: true });
  const get = new Proxy(realGet, {
    apply: (target, self, args) => {
      const [address, options, answer] = args;
      const url = Object.isString(address) || address instanceof URL ? new URL(address).href : "";
      if (!filterDownloads.some(t => url.startsWith(t)))
        return Reflect.apply(target, self, args);
      appendFileSync(log, `answered GET ${url}\n`);
      const createConnection = (): Duplex => new Duplex({
        read: () => undefined,
        write(_chunk, _encoding, done) {
          this.push(unavailable);
          this.push(null);
          done();
        }
      });
      return Object.isFunction(options) ? Reflect.apply(target, self, [address, { createConnection }, options]) : Reflect.apply(target, self, [address, { ...options, createConnection }, answer]);
    }
  });
  Object.defineProperty(https, "get", { value: get, configurable: true, writable: true });
  appendFileSync(log, `loaded ${processName()}\n`);
}
