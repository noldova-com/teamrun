/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { createServer, type IncomingMessage, type Server } from "node:http";

import { JsonReader } from "@noldova/context.json";
import { SharedMcpHeader, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

import { ServerReply } from "./server-reply.fixture.js";
import { SharedMcpAnswers } from "./shared-mcp-answers.fixture.js";

export class HttpMcpServer implements AsyncDisposable {
  private static readonly FLOOD: number = 20_000_000;
  public readonly requests: string[] = [];
  public readonly callers: string[] = [];
  public readonly dropped: string[] = [];
  public readonly droppedRequests: number[] = [];
  public readonly answers: SharedMcpAnswers = new SharedMcpAnswers();
  public refusal: number | null = null;
  public refusedMethod: string | null = null;
  public refusedText: string = "Refused.";
  public heldMethod: string | null = null;
  public onHeld: () => void = () => undefined;
  public flood: string | null = null;
  public deleteStatus: number = 200;
  public holdsDelete: boolean = false;
  public offersTools: boolean = true;
  public movedTo: string | null = null;
  public beforeAnswer: Promise<void> = Promise.resolve();
  private readonly held: (() => void)[] = [];
  private sessions: number = 0;
  private readonly server: Server;

  private constructor() {
    this.server = createServer((request, response) => {
      void ServerReply.bodyOfAsync(request).then(async body => {
        await this.beforeAnswer;
        const method = request.method === "POST" ? JsonReader.parse(body).readString("method") : String(request.method);
        const index = this.requests.push(method) - 1;
        this.callers.push(`${String(request.headers["authorization"])} ${String(request.headers["x-team"])}`);
        if (method === "initialize") {
          this.sessions += 1;
          response.setHeader("mcp-session-id", `session-${String(this.sessions)}`);
        }
        if (!Object.isNull(this.movedTo))
          response.setHeader("location", this.movedTo);
        response.on("close", () => {
          if (response.writableEnded)
            return;
          this.dropped.push(method);
          this.droppedRequests.push(index);
        });
        if (!Object.isNull(this.flood) && method === "tools/call") {
          response.writeHead(200, { "content-type": this.flood });
          response.write(`: hi\r\n\r\ndata: ${"x".repeat(HttpMcpServer.FLOOD)}`);
          return;
        }
        const reply = this.replyOf(request, body, method);
        if (method === this.heldMethod) {
          this.held.push(() => reply?.send(response));
          this.onHeld();
          return;
        }
        if (!Object.isNull(reply))
          reply.send(response);
      });
    });
  }

  public release(): void {
    this.heldMethod = null;
    for (const answer of this.held.splice(0))
      answer();
  }

  public static async startAsync(): Promise<HttpMcpServer> {
    const host = new HttpMcpServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public definitionOf(name: string, withHeaders: boolean = true): SharedMcpServerDefinition {
    return new SharedMcpServerDefinition(name, SharedMcpTransport.Http, null, [], [], `http://127.0.0.1:${String(ServerReply.portOf(this.server))}/mcp`,
      withHeaders ? [new SharedMcpHeader("X-Team", "SHARED_TEAM")] : [], withHeaders ? "SHARED_TOKEN" : null);
  }

  public countOf(method: string): number {
    return this.requests.filter(t => t === method).length;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private replyOf(request: IncomingMessage, body: string, method: string): ServerReply | null {
    if (!Object.isNull(this.movedTo))
      return new ServerReply(307, null, String.empty);
    if (method === "DELETE")
      return this.holdsDelete ? null : new ServerReply(this.deleteStatus, null, String.empty);
    if (request.method !== "POST")
      return new ServerReply(405, null, String.empty);
    if (!Object.isNull(this.refusal) && (Object.isNull(this.refusedMethod) || this.refusedMethod === method))
      return new ServerReply(this.refusal, "text/plain", this.refusedText);
    const message = JsonReader.parse(body);
    if (!message.hasField("id"))
      return new ServerReply(202, null, String.empty);
    const answered = this.answers.answer(message);
    if (Object.isNull(answered))
      return null;
    const result = method === "initialize" && !this.offersTools ? { ...answered, capabilities: {} } : answered;
    return new ServerReply(200, "application/json", JSON.stringify({ jsonrpc: "2.0", id: message.readValue("id"), result }));
  }
}
