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

import { CodexTestHost } from "./codex-test-host.fixture.js";
import { ServerReply } from "./server-reply.fixture.js";
import { Wait } from "./wait.fixture.js";

export class RealCodex implements AsyncDisposable {
  private static readonly CLOSE_LIMIT: number = 28_000;
  private static readonly PROXY_NAMES: readonly string[] = ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "https_proxy", "http_proxy", "all_proxy"];
  private static readonly LOCAL_NAMES: readonly string[] = ["NO_PROXY", "no_proxy"];

  public readonly host: CodexTestHost = new CodexTestHost();
  public readonly asked: string[] = [];
  private readonly begun: number = performance.now();
  private readonly marks: string[] = [];
  private readonly proxy: Server;
  private adapter: CodexAdapter | null = null;
  private isClosing: boolean = false;

  private constructor() {
    this.proxy = createServer((request, response) => {
      this.refuse(String(request.url));
      new ServerReply(403, null, String.empty).send(response);
    });
    this.proxy.on("connect", (request, socket) => {
      this.refuse(String(request.url));
      socket.on("error", () => socket.destroy());
      socket.end("HTTP/1.1 403 Forbidden\r\ncontent-length: 0\r\n\r\n");
    });
  }

  public static async start(port: number = 0): Promise<RealCodex> {
    const codex = new RealCodex();
    try {
      await codex.listenAsync(port);
      return codex;
    }
    catch (error) {
      await codex.host[Symbol.asyncDispose]();
      throw error;
    }
  }

  public get port(): number {
    return ServerReply.portOf(this.proxy);
  }

  public get seen(): string {
    return JSON.stringify({ asked: this.asked, marks: this.marks });
  }

  public createAdapter(): CodexAdapter {
    const address = `http://127.0.0.1:${String(this.port)}`;
    const environment = {
      ...this.host.environment,
      ...Object.fromEntries(RealCodex.PROXY_NAMES.map(t => [t, address])),
      ...Object.fromEntries(RealCodex.LOCAL_NAMES.map(t => [t, "127.0.0.1,localhost"]))
    };
    const program = createRequire(import.meta.url).resolve("@openai/codex/bin/codex.js");
    this.adapter = this.host.createAdapter(environment, new ProcessCommand(process.execPath, [program, "-c", "features.plugins=false"]), ProviderTimings.createDefault());
    return this.adapter;
  }

  public mark(what: string): void {
    this.marks.push(`${String(this.elapsed)} ms ${what}`);
  }

  public async stepAsync<T>(name: string, work: Promise<T>, limit: number, by: number, detail: () => string = () => String.empty): Promise<T> {
    this.mark(name);
    const failed = work.catch((error: unknown) => {
      throw new Error(`${name} failed: ${String(error)} ${this.seen}${detail()}`, { cause: error });
    });
    const time = Math.min(limit, Math.max(1, by - this.elapsed));
    const done = await Wait.within(failed, time, () => `${name} had not ended after ${String(time)} ms: ${this.seen}${detail()}`);
    this.mark(`${name} ended`);
    return done;
  }

  public async closeAsync(hasPassed: boolean): Promise<void> {
    const closed = this.stepAsync("Codex's close", this.stopAsync(), RealCodex.CLOSE_LIMIT, RealCodex.CLOSE_LIMIT);
    await (hasPassed ? closed : closed.catch(() => undefined));
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    try {
      if (!this.isClosing)
        await this.stopAsync();
    }
    finally {
      this.proxy.closeAllConnections();
      await new Promise<void>(resolve => this.proxy.close(() => resolve()));
    }
  }

  private get elapsed(): number {
    return Math.round(performance.now() - this.begun);
  }

  private async stopAsync(): Promise<void> {
    this.isClosing = true;
    try {
      await this.adapter?.shutdown();
    }
    finally {
      await this.host[Symbol.asyncDispose]();
    }
  }

  private refuse(address: string): void {
    this.asked.push(address);
    this.mark(`refused ${address}`);
  }

  private listenAsync(port: number): Promise<void> {
    const listening = Promise.withResolvers<void>();
    this.proxy.once("error", listening.reject);
    this.proxy.listen(port, "127.0.0.1", () => {
      this.proxy.off("error", listening.reject);
      listening.resolve();
    });
    return listening.promise;
  }
}
