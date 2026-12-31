/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { text } from "node:stream/consumers";

import "@noldova/context.core";

import { LocalServer } from "./local-server.ts";

export class LocalModelServer {
  public static readonly MODEL: string = "checking-model";

  private readonly server: Server;
  private readonly answerOf: (request: string) => string;
  public readonly address: string;
  public readonly requests: string[] = [];

  private constructor(server: Server, address: string, answerOf: (request: string) => string) {
    this.server = server;
    this.address = address;
    this.answerOf = answerOf;
    server.on("request", (request: IncomingMessage, response: ServerResponse) => void this.respondAsync(request, response));
  }

  public static async startAsync(answerOf: (request: string) => string): Promise<LocalModelServer> {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    return new LocalModelServer(server, `http://127.0.0.1:${String(Object.isNull(address) || Object.isString(address) ? 0 : address.port)}`, answerOf);
  }

  public closeAsync(): Promise<void> {
    return LocalServer.closeAsync(this.server);
  }

  private async respondAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = await text(request);
    if (request.url === "/v1/models")
      response.setHeader("content-type", "application/json").end(JSON.stringify({ data: [{ id: LocalModelServer.MODEL }] }));
    else if (request.url === "/v1/chat/completions") {
      this.requests.push(body);
      const piece = JSON.stringify({ choices: [{ delta: { content: this.answerOf(body) } }] });
      response.setHeader("content-type", "text/event-stream").end(`data: ${piece}\n\ndata: [DONE]\n\n`);
    }
    else
      response.writeHead(404).end();
  }
}
