/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createInterface } from "node:readline";

import { JsonReader } from "@noldova/context.json";

export class FakeGrokAgent {
  public run(): void {
    createInterface({ input: process.stdin }).on("line", line => this.answer(JsonReader.parse(line)));
  }

  private answer(message: JsonReader): void {
    if (!message.hasField("id") || !message.hasField("method"))
      return;
    this.answerCall(message.readInteger("id"), message.readString("method"));
  }

  private answerCall(id: number, method: string): void {
    if (method === "initialize")
      this.respond(id, { protocolVersion: 1, authMethods: [{ id: "cached_token", name: "Grok" }],
        agentCapabilities: { loadSession: true, promptCapabilities: { image: false } },
        _meta: { agentVersion: "1.0.30-fixture", modelState: { currentModelId: "grok-test", availableModels: [{ modelId: "grok-test", name: "Test model" }] } } });
    else if (method === "authenticate")
      this.respond(id, {});
    else if (method === "session/new")
      this.respond(id, { sessionId: "grok-session", configOptions: [
        { type: "select", id: "model", name: "Model", category: "model", currentValue: "grok-test", options: [{ value: "grok-test", name: "Test model" }] }
      ] });
    else if (method === "session/prompt")
      this.respond(id, { stopReason: "end_turn" });
    else
      process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method ${method}` } })}\n`);
  }

  private respond(id: number, result: object): void {
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, result })}\n`);
  }
}

new FakeGrokAgent().run();
