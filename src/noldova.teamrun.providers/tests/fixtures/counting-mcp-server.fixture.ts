/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { createServer, type Server } from "node:http";

import { ServerReply } from "./server-reply.fixture.js";

export class CountingMcpServer implements AsyncDisposable {
  public static readonly TOOL: string = "write";

  public readonly methods: string[] = [];
  private readonly server: Server;

  private constructor() {
    this.server = createServer((request, response) => {
      void ServerReply.bodyOfAsync(request).then(body => (request.method === "POST" ? this.answer(body) : new ServerReply(405, null, String.empty))
        .send(response));
    });
  }

  public static async start(): Promise<CountingMcpServer> {
    const host = new CountingMcpServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get url(): string {
    return `http://127.0.0.1:${String(ServerReply.portOf(this.server))}/mcp`;
  }

  public count(method: string): number {
    return this.methods.filter(t => t === method).length;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private answer(body: string): ServerReply {
    const message = JsonReader.parse(body);
    const method = message.readString("method");
    this.methods.push(method);
    if (!message.hasField("id"))
      return new ServerReply(202, null, String.empty);
    const version = message.hasField("params") ? message.readObject("params").readOptionalString("protocolVersion") : undefined;
    const result = method === "initialize"
      ? { protocolVersion: version, capabilities: { tools: {} }, serverInfo: { name: "counting", version: "1.0.0" } }
      : method === "tools/list"
        ? { tools: [{ name: CountingMcpServer.TOOL, description: "Writes a note.",
          inputSchema: { type: "object", properties: { text: { type: "string" } } } }] }
        : method === "tools/call" ? { content: [{ type: "text", text: "Written." }] } : {};
    return new ServerReply(200, "application/json", JSON.stringify({ jsonrpc: "2.0", id: message.readValue("id"), result }));
  }
}
