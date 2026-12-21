/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { createServer, type IncomingMessage, type Server } from "node:http";

import { ServerReply } from "./server-reply.fixture.js";

export class ScriptedMessagesServer implements AsyncDisposable {
  public readonly tools: (readonly string[])[] = [];
  public readonly efforts: (string | null)[] = [];
  public answer: (tools: readonly string[], conversation: string) => readonly Record<string, unknown>[] = () => [{ type: "text", text: "Done." }];
  private readonly server: Server;
  private answered: number = 0;

  private constructor() {
    this.server = createServer((request, response) => {
      void this.answerAsync(request).then(reply => reply.send(response));
    });
  }

  public static async start(): Promise<ScriptedMessagesServer> {
    const host = new ScriptedMessagesServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get address(): string {
    return `http://127.0.0.1:${String(ServerReply.portOf(this.server))}`;
  }

  public toolUse(name: string, input: Record<string, unknown>): Record<string, unknown> {
    this.answered++;
    return { type: "tool_use", id: `toolu_${name}_${String(this.answered)}`, name, input };
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private async answerAsync(request: IncomingMessage): Promise<ServerReply> {
    const url = String(request.url);
    const text = await ServerReply.bodyOfAsync(request);
    if (url.includes("count_tokens"))
      return new ServerReply(200, "application/json", JSON.stringify({ input_tokens: 10 }));
    if (!url.startsWith("/v1/messages"))
      return new ServerReply(404, "text/plain", "missing");
    const body = JsonReader.parse(text);
    const tools = body.hasField("tools") ? body.readObjectArray("tools").map(t => t.readString("name")) : [];
    this.tools.push(tools);
    this.efforts.push(body.hasField("output_config") ? body.readObject("output_config").readString("effort") : null);
    const blocks = this.answer(tools, JSON.stringify(body.readValue("messages")));
    const stop = blocks.some(t => t["type"] === "tool_use") ? "tool_use" : "end_turn";
    if (!body.hasField("stream") || !body.readBoolean("stream"))
      return new ServerReply(200, "application/json", JSON.stringify({ id: "msg_scripted", type: "message", role: "assistant", model: "fake-model",
        content: blocks, stop_reason: stop, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } }));
    return new ServerReply(200, "text/event-stream", ScriptedMessagesServer.stream(blocks, stop));
  }

  private static stream(blocks: readonly Record<string, unknown>[], stop: string): string {
    const events: Record<string, unknown>[] = [{ type: "message_start", message: { id: "msg_scripted", type: "message", role: "assistant", model: "fake-model",
      content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }];
    blocks.forEach((block, index) => {
      const text = block["type"] === "text";
      events.push({ type: "content_block_start", index, content_block: text ? { type: "text", text: "" } : { ...block, input: {} } });
      events.push({ type: "content_block_delta", index, delta: text ? { type: "text_delta", text: block["text"] }
        : { type: "input_json_delta", partial_json: JSON.stringify(block["input"]) } });
      events.push({ type: "content_block_stop", index });
    });
    events.push({ type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } });
    events.push({ type: "message_stop" });
    return events.map(t => `event: ${String(t["type"])}\ndata: ${JSON.stringify(t)}\n\n`).join("");
  }
}
