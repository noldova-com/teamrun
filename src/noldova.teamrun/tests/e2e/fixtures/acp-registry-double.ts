/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";

import type { IAcpRegistry } from "../interfaces/i-acp-registry.ts";
import { preloadRuntime } from "./runtime-preload.ts";

const log = process.env["TEAMRUN_ACP_REGISTRY_DOUBLE_LOG"];
const registryHost = "cdn.agentclientprotocol.com";
const registryUrl = "https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json";
const registry = readFileSync(path.join(import.meta.dirname, "acp-registry.json"), "utf8");
const icon = readFileSync(path.join(import.meta.dirname, "acp-registry-icon.svg"), "utf8");
const listed: IAcpRegistry = JSON.parse(registry);
const icons: ReadonlySet<string> = new Set(listed.agents.map(t => t.icon));
const realFetch = globalThis.fetch;
const realConnect = tls.connect;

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
    if (url.hostname !== registryHost)
      return realFetch(input, init);
    const request = `${methodOf(input, init)} ${url.href}`;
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
  appendFileSync(log, `loaded ${processName()}\n`);
}
