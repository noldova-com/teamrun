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

import type { ILocalChatServerAnswer } from "../interfaces/i-local-chat-server-answer.js";

export class LocalChatServer implements AsyncDisposable {
  public static readonly MODEL: string = "fake-model";

  private readonly server: Server;
  private readonly answers: ILocalChatServerAnswer[] = [];

  public readonly bodies: Record<string, unknown>[] = [];
  public readonly facts: Map<string, string> = new Map();
  public readonly authorizations: (string | null)[] = [];
  public models: readonly string[] = [LocalChatServer.MODEL];
  public requiredKey: string | null = null;
  public movedTo: string | null = null;

  private constructor() {
    this.server = createServer((request, response) => {
      void this.answerAsync(request).then(([status, type, body]) => {
        response.statusCode = status;
        response.setHeader("content-type", type);
        if (status === 307)
          response.setHeader("location", `${String(this.movedTo)}${String(request.url)}`);
        response.end(body);
      });
    });
  }

  public static async start(): Promise<LocalChatServer> {
    const host = new LocalChatServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get address(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  public answer(...answers: readonly ILocalChatServerAnswer[]): this {
    this.answers.push(...answers);
    return this;
  }

  public toolNames(index: number): readonly string[] {
    const tools = this.bodies[index]?.["tools"];
    return Array.isArray(tools) ? tools.map((t: { readonly function: { readonly name: string } }) => t.function.name) : [];
  }

  public tell(method: string, path: string, body: object): this {
    return this.tellText(method, path, JSON.stringify(body));
  }

  public tellText(method: string, path: string, text: string): this {
    this.facts.set(`${method} ${path}`, text);
    return this;
  }

  public messages(index: number): readonly Record<string, unknown>[] {
    const messages = this.bodies[index]?.["messages"];
    return Array.isArray(messages) ? messages as Record<string, unknown>[] : [];
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private async answerAsync(request: IncomingMessage): Promise<[number, string, string]> {
    if (!Object.isNull(this.movedTo))
      return [307, "text/plain", "moved"];
    this.authorizations.push(request.headers.authorization ?? null);
    if (!Object.isNull(this.requiredKey) && request.headers.authorization !== `Bearer ${this.requiredKey}`)
      return [401, "application/json", JSON.stringify({ error: { message: "Invalid API key" } })];
    if (request.url === "/v1/models")
      return [200, "application/json", JSON.stringify({ data: this.models.map(t => ({ id: t })) })];
    const fact = this.facts.get(`${String(request.method)} ${String(request.url)}`);
    if (!Object.isUndefined(fact))
      return [200, "application/json", fact];
    if (request.url !== "/v1/chat/completions")
      return [404, "text/plain", "missing"];
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    this.bodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
    const answer = this.answers.shift() ?? { text: "Done." };
    if (!Object.isUndefined(answer.error))
      return [500, "application/json", JSON.stringify({ error: { message: answer.error } })];
    if (!Object.isUndefined(answer.raw))
      return [200, "text/event-stream", answer.raw];
    if (!Object.isUndefined(answer.events))
      return [200, "text/event-stream", LocalChatServer.stream(answer.events)];
    const events: unknown[] = [];
    if (!Object.isUndefined(answer.reasoning))
      events.push({ choices: [{ delta: { reasoning_content: answer.reasoning } }] });
    if (!Object.isUndefined(answer.text))
      events.push({ choices: [{ delta: { content: answer.text } }] });
    (answer.calls ?? []).forEach((call, index) => events.push({
      choices: [{ delta: { tool_calls: [{ index, id: `call-${String(this.bodies.length)}-${String(index)}`,
        function: { name: call.name, arguments: JSON.stringify(call.arguments) } }] } }]
    }));
    events.push({ choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } });
    return [200, "text/event-stream", LocalChatServer.stream(events)];
  }

  private static stream(events: readonly unknown[]): string {
    return `${events.map(t => `data: ${JSON.stringify(t)}\n\n`).join("")}data: [DONE]\n\n`;
  }
}
