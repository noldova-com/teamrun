/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export class RecordingModelServer implements AsyncDisposable {
  public readonly urls: string[] = [];
  public readonly headers: IncomingHttpHeaders[] = [];
  private readonly server: Server;

  private constructor() {
    this.server = createServer((request, response) => {
      this.urls.push(String(request.url));
      this.headers.push(request.headers);
      request.resume();
      response.statusCode = 400;
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "Recorded and refused." } }));
    });
  }

  public static async start(): Promise<RecordingModelServer> {
    const host = new RecordingModelServer();
    await new Promise<void>(resolve => host.server.listen(0, "127.0.0.1", resolve));
    return host;
  }

  public get address(): string {
    const { port } = this.server.address() as AddressInfo;
    return `http://127.0.0.1:${String(port)}`;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.server.closeAllConnections();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }
}
