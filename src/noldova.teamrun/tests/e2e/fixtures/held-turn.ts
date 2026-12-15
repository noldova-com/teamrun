/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type Server, type ServerResponse } from "node:http";

import { LocalServer } from "./local-server.ts";

export class HeldTurn {
  private readonly server: Server;
  private readonly waiting: ServerResponse[] = [];
  public readonly address: string;

  private constructor(server: Server, address: string) {
    this.server = server;
    this.address = address;
    server.on("request", (_request, response: ServerResponse) => this.waiting.push(response));
  }

  public get isHeld(): boolean {
    return this.waiting.length > 0;
  }

  public static async startAsync(): Promise<HeldTurn> {
    const server = createServer();
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    return new HeldTurn(server, `http://127.0.0.1:${String(Object.isNull(address) || Object.isString(address) ? 0 : address.port)}/`);
  }

  public release(): void {
    for (const response of this.waiting.splice(0))
      response.end();
  }

  public closeAsync(): Promise<void> {
    this.release();
    return LocalServer.closeAsync(this.server);
  }
}
