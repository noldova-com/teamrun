/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo, Socket } from "node:net";

import type { ILocalChatServerAnswer } from "../interfaces/i-local-chat-server-answer.js";

export class LocalChatServer implements AsyncDisposable {
  public static readonly MODEL: string = "fake-model";

  private readonly server: Server;
  private readonly answers: ILocalChatServerAnswer[] = [];

  public readonly bodies: Record<string, unknown>[] = [];
  public readonly quiet: Set<Socket> = new Set();
  public readonly facts: Map<string, string> = new Map();
  public models: readonly string[] = [LocalChatServer.MODEL];
  public movedTo: string | null = null;
  public readonly summaries: string[] = [];
  public readonly summaryBodies: Record<string, unknown>[] = [];
  public summary: ILocalChatServerAnswer = { text: "Summary of the work." };
  public beforeSummary: () => void = () => undefined;
  public beforeEnd: (path: string, begin: () => Promise<void>) => Promise<void> = () => Promise.resolve();
  public refusedSummaries: number = 0;
  public contextSize: number | null = null;
  public countTokens: (request: string) => number | null = () => 10;
  public rendered: Readonly<Record<string, unknown>> | null = null;

  private constructor() {
    this.server = createServer((request, response) => {
      this.quiet.delete(request.socket);
      void this.answerAsync(request).then(async ([status, type, body]) => {
        response.statusCode = status;
        response.setHeader("content-type", type);
        if (status === 307)
          response.setHeader("location", `${String(this.movedTo)}${String(request.url)}`);
        await this.beforeEnd(String(request.url), () => new Promise(resolve => response.write(": waiting\n\n", () => resolve())));
        response.end(body);
      });
    });
    this.server.on("connection", socket => this.quiet.add(socket));
  }

  public static async start(): Promise<LocalChatServer> {
    const host = new LocalChatServer();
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

  public drop(): void {
    this.server.closeAllConnections();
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

  public tellLevels(...levels: readonly unknown[]): this {
    return this.tell("GET", "/props", { default_generation_settings: { n_ctx: 32768 }, chat_template_caps: { reasoning_effort_levels: levels } });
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
    if (request.url === "/v1/models")
      return [200, "application/json", JSON.stringify({ data: this.models.map(t => ({ id: t })) })];
    const fact = this.facts.get(`${String(request.method)} ${String(request.url)}`);
    if (!Object.isUndefined(fact))
      return [200, "application/json", fact];
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    const text = Buffer.concat(chunks).toString("utf8");
    if (request.url === "/apply-template" && !Object.isNull(this.rendered))
      return [200, "application/json", JSON.stringify({ prompt: this.rendered[String(text.includes("\"enable_thinking\":true"))] })];
    if (request.url !== "/v1/chat/completions")
      return [404, "text/plain", "missing"];
    const isSummary = text.includes("Summarize the chat below");
    if (isSummary) {
      this.summaries.push(text);
      this.summaryBodies.push(JSON.parse(text) as Record<string, unknown>);
      this.beforeSummary();
    }
    else
      this.bodies.push(JSON.parse(text) as Record<string, unknown>);
    const isTooLong = isSummary ? this.refusedSummaries-- > 0
      : !Object.isNull(this.contextSize) && (this.countTokens(text) ?? text.length / 2) > this.contextSize;
    if (isTooLong)
      return [400, "application/json", JSON.stringify({ error: { code: 400, message: "the request exceeds the available context size, try increasing it",
        type: "exceed_context_size_error", n_ctx: this.contextSize } })];
    const answer = isSummary ? this.summary : this.answers.shift() ?? { text: "Done." };
    if (!Object.isUndefined(answer.error))
      return [answer.status ?? 500, "application/json", JSON.stringify({ error: { message: answer.error } })];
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
    const counted = this.countTokens(text);
    if (!Object.isNull(counted))
      events.push({ choices: [], usage: { prompt_tokens: counted, completion_tokens: 5 } });
    return [200, "text/event-stream", LocalChatServer.stream(events)];
  }

  private static stream(events: readonly unknown[]): string {
    return `${events.map(t => `data: ${JSON.stringify(t)}\n\n`).join("")}data: [DONE]\n\n`;
  }
}
