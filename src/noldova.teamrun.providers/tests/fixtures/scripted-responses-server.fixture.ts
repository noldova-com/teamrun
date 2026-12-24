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

export class ScriptedResponsesServer implements AsyncDisposable {
  public readonly conversations: string[] = [];
  public readonly efforts: (string | null)[] = [];
  public answer: (tools: readonly string[], conversation: string) => Promise<readonly Record<string, unknown>[]> = () => Promise.resolve([this.text("Done.")]);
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

  public static async start(): Promise<ScriptedResponsesServer> {
    const host = new ScriptedResponsesServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get isListening(): boolean {
    return this.server.listening;
  }

  public get address(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  public text(value: string): Record<string, unknown> {
    this.answered++;
    return { type: "message", id: `msg_${String(this.answered)}`, role: "assistant", status: "completed",
      content: [{ type: "output_text", text: value, annotations: [] }] };
  }

  public call(namespace: string, name: string, input: Record<string, unknown>): Record<string, unknown> {
    this.answered++;
    return { type: "function_call", id: `fc_${String(this.answered)}`, call_id: `call_${name}_${String(this.answered)}`, namespace, name,
      arguments: JSON.stringify(input), status: "completed" };
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private async answerAsync(request: IncomingMessage): Promise<[number, string, string]> {
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    if (!String(request.url).endsWith("/v1/responses"))
      return [404, "text/plain", "missing"];
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { tools?: { name: string }[]; input: unknown[]; reasoning?: { effort?: string } };
    this.efforts.push(body.reasoning?.effort ?? null);
    const conversation = JSON.stringify(body.input);
    this.conversations.push(conversation);
    const items = await this.answer((body.tools ?? []).map(t => t.name), conversation);
    return [200, "text/event-stream", ScriptedResponsesServer.stream(items)];
  }

  private static stream(items: readonly Record<string, unknown>[]): string {
    const events: Record<string, unknown>[] = [{ type: "response.created",
      response: { id: "resp_scripted", object: "response", status: "in_progress", output: [] } }];
    items.forEach((item, index) => {
      events.push({ type: "response.output_item.added", output_index: index, item });
      events.push({ type: "response.output_item.done", output_index: index, item });
    });
    events.push({ type: "response.completed", response: { id: "resp_scripted", object: "response", status: "completed", output: [], usage: { input_tokens: 10,
      input_tokens_details: { cached_tokens: 0 }, output_tokens: 5, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 15 } } });
    return events.map(t => `event: ${String(t["type"])}\ndata: ${JSON.stringify(t)}\n\n`).join("");
  }
}
