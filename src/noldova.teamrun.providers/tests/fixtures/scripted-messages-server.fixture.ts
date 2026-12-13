/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export class ScriptedMessagesServer implements AsyncDisposable {
  public readonly tools: (readonly string[])[] = [];
  public answer: (tools: readonly string[], conversation: string) => readonly Record<string, unknown>[] = () => [{ type: "text", text: "Done." }];
  private readonly server: Server;
  private answered: number = 0;

  private constructor() {
    this.server = createServer((request, response) => {
      void this.answerAsync(request).then(([status, type, body]) => {
        response.statusCode = status;
        response.setHeader("content-type", type);
        response.end(body);
      });
    });
  }

  public static async start(): Promise<ScriptedMessagesServer> {
    const host = new ScriptedMessagesServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get address(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  public toolUse(name: string, input: Record<string, unknown>): Record<string, unknown> {
    this.answered++;
    return { type: "tool_use", id: `toolu_${name}_${String(this.answered)}`, name, input };
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private async answerAsync(request: IncomingMessage): Promise<[number, string, string]> {
    const url = String(request.url);
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    if (url.includes("count_tokens"))
      return [200, "application/json", JSON.stringify({ input_tokens: 10 })];
    if (!url.startsWith("/v1/messages"))
      return [404, "text/plain", "missing"];
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { stream?: boolean; tools?: { name: string }[]; messages: unknown[] };
    const tools = (body.tools ?? []).map(t => t.name);
    this.tools.push(tools);
    const blocks = this.answer(tools, JSON.stringify(body.messages));
    const stop = blocks.some(t => t["type"] === "tool_use") ? "tool_use" : "end_turn";
    if (body.stream !== true)
      return [200, "application/json", JSON.stringify({ id: "msg_scripted", type: "message", role: "assistant", model: "fake-model", content: blocks,
        stop_reason: stop, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } })];
    return [200, "text/event-stream", ScriptedMessagesServer.stream(blocks, stop)];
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
