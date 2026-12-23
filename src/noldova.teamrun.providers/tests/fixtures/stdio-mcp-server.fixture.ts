/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { JsonReader } from "@noldova/context.json";
import { SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

import { SharedMcpAnswers } from "./shared-mcp-answers.fixture.js";

export class StdioMcpServer {
  public static readonly SILENT: string = "--silent";
  public static readonly DEAF: string = "--deaf";
  public static readonly FLOODS: string = "--floods";
  private static readonly FLOOD: number = 20_000_000;
  private readonly answers: SharedMcpAnswers = new SharedMcpAnswers();
  private readonly record: string = String(process.argv[2]);
  private readonly habit: string | undefined = process.argv[3];

  public static definitionOf(name: string, record: string, ...habits: readonly string[]): SharedMcpServerDefinition {
    return new SharedMcpServerDefinition(name, SharedMcpTransport.Stdio, process.execPath,
      [fileURLToPath(new URL("./stdio-mcp-server.fixture.js", import.meta.url)), record, ...habits], ["SHARED_KEY"], null, [], null);
  }

  public static startsOf(record: string): readonly number[] {
    return existsSync(record) ? readFileSync(record, "utf8").trim().split("\n").map(t => Number(t)) : [];
  }

  public static toldOf(record: string): readonly string[] {
    return readFileSync(`${record}.told`, "utf8").trim().split("\n");
  }

  public static isRunning(processId: number): boolean {
    try {
      process.kill(processId, 0);
      return true;
    }
    catch {
      return false;
    }
  }

  public static addressOf(record: string): string {
    return `${record}.address`;
  }

  public async runAsync(): Promise<void> {
    await this.holdLifeAsync();
    appendFileSync(this.record, `${String(process.pid)}\n`);
    process.stdout.write("A line that is no message.\n");
    process.stderr.write("A line for the log.\n");
    if (this.habit === StdioMcpServer.DEAF)
      setInterval(() => undefined, 1000);
    createInterface({ input: process.stdin }).on("line", line => this.read(line));
  }

  private async holdLifeAsync(): Promise<void> {
    const address = StdioMcpServer.addressOf(this.record);
    if (!existsSync(address))
      return;
    const life = connect(Number(readFileSync(address, "utf8")), "127.0.0.1");
    await once(life, "connect");
    life.on("error", () => undefined);
    life.unref();
  }

  private read(line: string): void {
    if (this.habit === StdioMcpServer.SILENT)
      return;
    const message = JsonReader.parse(line);
    if (!message.hasField("id"))
      return;
    if (this.habit === StdioMcpServer.FLOODS) {
      process.stdout.write("x".repeat(StdioMcpServer.FLOOD));
      return;
    }
    if (line.includes("\"die\""))
      process.exit(1);
    if (line.includes("\"tell.name\""))
      appendFileSync(`${this.record}.told`, `${message.readObject("params").readObject("arguments").readString("name")} ${String(process.env["SHARED_KEY"])}\n`);
    if (line.includes("\"grow\""))
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/tools/list_changed" })}\n`);
    if (line.includes("\"hang\""))
      appendFileSync(`${this.record}.told`, "hangs\n");
    const result = this.answers.answer(message);
    if (result !== null)
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.readValue("id"), result })}\n`);
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await new StdioMcpServer().runAsync();
