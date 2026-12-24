/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import type { JsonObject } from "@noldova/context.json";

export class RuntimeCall {
  public static readonly ANSWER: string = "answered";
  private static readonly CLIENT: string = "cli";

  public static async runAsync(packages: string, data: string, calls: string): Promise<string> {
    const { DataDirectory, DiscoveryReader, Endpoint, RuntimeBuild, RuntimeClient }: typeof import("@noldova/desktop.runtime") = await import(await RuntimeCall.locateAsync(packages, "desktop.runtime"));
    const { QualifiedName }: typeof import("@noldova/desktop.protocol") = await import(await RuntimeCall.locateAsync(packages, "desktop.protocol"));
    const discovery = await DiscoveryReader.readAsync(new DataDirectory(data));
    if (Object.isNull(discovery))
      return "No runtime runs yet.";
    const client = await RuntimeClient.connectAsync(Endpoint.parse(discovery.endpoint), discovery.token, RuntimeBuild.identity, RuntimeCall.CLIENT,
      { onEvent: () => undefined, onDisconnected: () => undefined });
    const requests: readonly JsonObject[] = JSON.parse(calls);
    for (const { method, payload = null } of requests) {
      const { failure } = await client.callAsync(QualifiedName.parse(String(method)), payload);
      if (!Object.isUndefined(failure))
        return `${String(method)} failed: ${failure.message}`;
    }
    return RuntimeCall.ANSWER;
  }

  private static async locateAsync(packages: string, name: string): Promise<string> {
    const folder = path.join(packages, "@noldova", name);
    const manifest = JSON.parse(await readFile(path.join(folder, "package.json"), "utf8"));
    return pathToFileURL(path.join(folder, manifest.exports["."].default)).href;
  }
}

if (import.meta.main) {
  const [packages = "", data = "", calls = "[]"] = process.argv.slice(2);
  process.stdout.write(`${await RuntimeCall.runAsync(packages, data, calls)}\n`, () => process.exit(0));
}
