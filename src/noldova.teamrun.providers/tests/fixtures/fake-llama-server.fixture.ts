/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export class FakeLlamaServer {
  public static readonly TARGET_VARIABLE: string = "TEAMRUN_FAKE_LLAMA_TARGET";
  public static readonly RECORD_VARIABLE: string = "TEAMRUN_FAKE_LLAMA_RECORD";
  public static readonly EXIT_VARIABLE: string = "TEAMRUN_FAKE_LLAMA_EXIT";

  private readonly args: readonly string[] = process.argv.slice(2);
  private readonly key: string;
  private checks: number = 0;

  public constructor() {
    this.key = readFileSync(this.valueOf("--api-key-file"), "utf8").trim();
  }

  public static get file(): string {
    return fileURLToPath(new URL("./fake-llama-server.fixture.js", import.meta.url));
  }

  public run(): void {
    const exit = process.env[FakeLlamaServer.EXIT_VARIABLE];
    const record = process.env[FakeLlamaServer.RECORD_VARIABLE];
    if (record !== undefined)
      writeFileSync(record, JSON.stringify({ args: this.args, keyLength: this.key.length }));
    if (exit !== undefined) {
      process.stderr.write("first line\nlast words\n");
      process.exit(Number(exit));
    }
    createServer((request, response) => {
      void this.answerAsync(request, response);
    }).listen(Number(this.valueOf("--port")), this.valueOf("--host"));
  }

  private async answerAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.url === "/health") {
      this.checks += 1;
      response.statusCode = this.checks === 1 ? 503 : 200;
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
    const target = `${String(process.env[FakeLlamaServer.TARGET_VARIABLE])}${String(request.url)}`;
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
