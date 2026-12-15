/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { type AddressInfo, createServer as createSocketServer } from "node:net";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export class FakeLlamaServer {
  public static readonly REFUSES_FIRST: string = "--refuses-first";
  private readonly args: readonly string[] = process.argv.slice(2);
  private readonly key: string;
  private checks: number = 0;

  public constructor() {
    this.key = readFileSync(this.valueOf("--api-key-file"), "utf8").trim();
  }

  public static get file(): string {
    return fileURLToPath(new URL("./fake-llama-server.fixture.js", import.meta.url));
  }

  public static releaseOf(record: string): string {
    return `${record}.release`;
  }

  public static refusalOf(record: string): string {
    return `${record}.refused`;
  }

  public static argumentsOf(target: string, record: string, exit: number | null, health: string | null): readonly string[] {
    return [FakeLlamaServer.file, "--target", target, "--record", record, ...exit === null ? [] : ["--exit", String(exit)], ...health === null ? [] : [health]];
  }

  public run(): void {
    writeFileSync(this.valueOf("--record"), JSON.stringify({ args: this.args, keyLength: this.key.length, variables: Object.keys(process.env).sort() }));
    if (this.args.includes("--exit")) {
      process.stderr.write("first line\nlast words\n");
      process.exit(Number(this.valueOf("--exit")));
    }
    const server = createServer((request, response) => {
      void this.answerAsync(request, response);
    });
    if (this.args.includes("--hangs-up")) {
      const hanging = createSocketServer(socket => socket.destroy());
      hanging.listen(0, "127.0.0.1", () => {
        process.stderr.write(`srv  server_on_listening: listening on http://127.0.0.1:${String((hanging.address() as AddressInfo).port)}\n`);
      });
      return;
    }
    server.listen(Number(this.valueOf("--port")), this.valueOf("--host"), () => {
      if (!this.args.includes("--silent"))
        process.stderr.write(`srv  server_on_listening: listening on http://127.0.0.1:${String((server.address() as AddressInfo).port)}\n`);
    });
  }

  private async answerAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.url === "/health") {
      this.checks += 1;
      if (this.checks === 1 && this.args.includes(FakeLlamaServer.REFUSES_FIRST)) {
        writeFileSync(FakeLlamaServer.refusalOf(this.valueOf("--record")), "");
        request.socket.destroy();
        return;
      }
      const held = this.args.includes("--held") && !existsSync(FakeLlamaServer.releaseOf(this.valueOf("--record")));
      response.statusCode = this.checks === 1 || this.args.includes("--sick") || held ? 503 : 200;
      response.end("{}");
      return;
    }
    if (request.headers.authorization !== `Bearer ${this.key}`) {
      response.statusCode = 401;
      response.end(JSON.stringify({ error: { message: "Invalid API Key" } }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    const target = `${this.valueOf("--target")}${String(request.url)}`;
    const answer = request.method === "POST"
      ? await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: Buffer.concat(chunks).toString("utf8") })
      : await fetch(target);
    response.statusCode = answer.status;
    response.setHeader("content-type", answer.headers.get("content-type") ?? "text/plain");
    response.end(await answer.text());
  }

  private valueOf(flag: string): string {
    return String(this.args[this.args.indexOf(flag) + 1]);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  new FakeLlamaServer().run();
