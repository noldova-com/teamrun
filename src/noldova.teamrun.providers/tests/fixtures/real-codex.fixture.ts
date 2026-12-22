/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";

import { type CodexAdapter, ProcessCommand, ProviderTimings } from "@noldova/teamrun.providers";

import type { CodexTestHost } from "./codex-test-host.fixture.js";
import { ServerReply } from "./server-reply.fixture.js";

export class RealCodex implements AsyncDisposable {
  private static readonly proxyNames: readonly string[] = ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "https_proxy", "http_proxy", "all_proxy"];
  private static readonly localNames: readonly string[] = ["NO_PROXY", "no_proxy"];

  public readonly asked: string[] = [];
  private readonly proxy: Server;

  private constructor() {
    this.proxy = createServer((request, response) => {
      this.asked.push(String(request.url));
      new ServerReply(403, null, String.empty).send(response);
    });
    this.proxy.on("connect", (request, socket) => {
      this.asked.push(String(request.url));
      socket.on("error", () => socket.destroy());
      socket.end("HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n");
    });
  }

  public static async start(): Promise<RealCodex> {
    const codex = new RealCodex();
    await new Promise<void>(resolve => codex.proxy.listen(0, "127.0.0.1", resolve));
    return codex;
  }

  public createAdapter(host: CodexTestHost): CodexAdapter {
    const address = `http://127.0.0.1:${String(ServerReply.portOf(this.proxy))}`;
    const environment = {
      ...host.environment,
      ...Object.fromEntries(RealCodex.proxyNames.map(t => [t, address])),
      ...Object.fromEntries(RealCodex.localNames.map(t => [t, "127.0.0.1,localhost"]))
    };
    const program = createRequire(import.meta.url).resolve("@openai/codex/bin/codex.js");
    return host.createAdapter(environment, new ProcessCommand(process.execPath, [program, "-c", "features.plugins=false"]), ProviderTimings.createDefault());
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.proxy.closeAllConnections();
    await new Promise<void>(resolve => this.proxy.close(() => resolve()));
  }
}
