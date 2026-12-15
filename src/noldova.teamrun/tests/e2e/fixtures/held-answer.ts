/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { createServer, type Server, type ServerResponse } from "node:http";

import { LocalServer } from "./local-server.ts";

export class HeldAnswer {
  private readonly server: Server;
  private readonly waiting: ServerResponse[] = [];
  private isReleased: boolean = false;
  public readonly address: string;

  private constructor(server: Server, address: string) {
    this.server = server;
    this.address = address;
    server.on("request", (_request, response: ServerResponse) => this.hold(response));
  }

  public get isHeld(): boolean {
    return this.waiting.length > 0;
  }

  public static async startAsync(): Promise<HeldAnswer> {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    return new HeldAnswer(server, `http://127.0.0.1:${String(Object.isNull(address) || Object.isString(address) ? 0 : address.port)}/`);
  }

  public static async duringAsync<T>(work: (held: HeldAnswer) => Promise<T>): Promise<T> {
    const held = await HeldAnswer.startAsync();
    try {
      return await work(held);
    }
    finally {
      await held.closeAsync();
    }
  }

  public release(): void {
    this.isReleased = true;
    for (const response of this.waiting.splice(0))
      response.end();
  }

  public closeAsync(): Promise<void> {
    this.release();
    return LocalServer.closeAsync(this.server);
  }

  private hold(response: ServerResponse): void {
    if (this.isReleased)
      response.end();
    else
      this.waiting.push(response);
  }
}
