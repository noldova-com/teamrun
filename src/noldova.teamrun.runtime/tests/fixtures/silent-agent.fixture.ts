/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

import { JsonReader } from "@noldova/context.json";

export class SilentAgent {
  public static readonly words: string = "Half an answer";
  public static readonly programsVariable: string = "TEAMRUN_SILENT_AGENT_PROGRAMS";
  private static readonly COMMAND: string = "setInterval(() => undefined, 1000);";

  private isSilent: boolean = false;

  public run(): void {
    if (process.argv.includes("--version")) {
      process.stdout.write("codex-cli 1.0.0\n");
      return;
    }
    setInterval(() => undefined, 1000);
    createInterface({ input: process.stdin }).on("line", line => this.answer(JsonReader.parse(line)));
  }

  private answer(message: JsonReader): void {
    if (this.isSilent || !message.hasField("id") || !message.hasField("method"))
      return;
    const id = message.toJson()["id"];
    switch (message.readString("method")) {
      case "initialize":
        this.respond(id, { protocolVersion: 1, authMethods: [{ id: "cached_token", name: "Grok" }], userAgent: "codex-cli/1.0.0 (fixture)",
          agentCapabilities: { loadSession: true, mcpCapabilities: { http: true }, promptCapabilities: { image: false } },
          _meta: { agentVersion: "1.0.30-fixture", modelState: { currentModelId: "fixture", availableModels: [{ modelId: "fixture", name: "Fixture" }] } } });
        break;
      case "authenticate":
        this.respond(id, {});
        break;
      case "account/read":
        this.respond(id, { account: { type: "chatgpt", email: "fixture@example.com", planType: "pro" } });
        break;
      case "config/read":
        this.respond(id, { config: { model: null }, origins: {} });
        break;
      case "configRequirements/read":
        this.respond(id, { requirements: null });
        break;
      case "session/new":
        this.respond(id, { sessionId: "silent", models: { currentModelId: "fixture" }, _meta: { reasoningEffort: "low" } });
        break;
      case "session/set_mode":
      case "session/set_model":
        this.respond(id, {});
        break;
      case "thread/start":
        this.respond(id, { thread: { id: "silent" }, model: "fixture", reasoningEffort: null, modelProvider: "openai" });
        break;
      case "session/prompt":
        this.write({ method: "session/update", params: { sessionId: "silent",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: SilentAgent.words } } } });
        this.fallSilent();
        break;
      case "turn/start":
        this.respond(id, { turn: { id: "turn" } });
        this.write({ method: "turn/started", params: { threadId: "silent", turn: { id: "turn", status: "inProgress" } } });
        this.write({ method: "item/agentMessage/delta", params: { threadId: "silent", turnId: "turn", itemId: "words", delta: SilentAgent.words } });
        this.fallSilent();
        break;
      default:
        this.write({ id, error: { code: -32601, message: "The fixture doesn't know this method." } });
        break;
    }
  }

  private fallSilent(): void {
    this.isSilent = true;
    const command = spawn(process.execPath, ["-e", SilentAgent.COMMAND], { stdio: "ignore" });
    appendFileSync(String(process.env[SilentAgent.programsVariable]), `${process.pid}\n${command.pid}\n`);
  }

  private respond(id: unknown, result: object): void {
    this.write({ id, result });
  }

  private write(message: object): void {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  }
}
