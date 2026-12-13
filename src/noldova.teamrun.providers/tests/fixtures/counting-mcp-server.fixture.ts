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

export class CountingMcpServer implements AsyncDisposable {
  public static readonly TOOL: string = "write";

  public readonly methods: string[] = [];
  private readonly server: Server;

  private constructor() {
    this.server = createServer((request, response) => {
      void CountingMcpServer.bodyOfAsync(request).then(body => {
        const [status, text] = request.method === "POST" ? this.answer(body) : [405, String.empty];
        response.statusCode = status;
        if (text !== String.empty)
          response.setHeader("content-type", "application/json");
        response.end(text);
      });
    });
  }

  public static async start(): Promise<CountingMcpServer> {
    const host = new CountingMcpServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get url(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}/mcp`;
  }

  public count(method: string): number {
    return this.methods.filter(t => t === method).length;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }

  private answer(body: string): [number, string] {
    const message = JSON.parse(body) as { id?: number | string; method: string; params?: { protocolVersion?: string } };
    this.methods.push(message.method);
    if (Object.isUndefined(message.id))
      return [202, String.empty];
    const result = message.method === "initialize"
      ? { protocolVersion: message.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "counting", version: "1.0.0" } }
      : message.method === "tools/list"
        ? { tools: [{ name: CountingMcpServer.TOOL, description: "Writes a note.", inputSchema: { type: "object", properties: { text: { type: "string" } } } }] }
        : message.method === "tools/call" ? { content: [{ type: "text", text: "Written." }] } : {};
    return [200, JSON.stringify({ jsonrpc: "2.0", id: message.id, result })];
  }

  private static async bodyOfAsync(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString("utf8");
  }
}
