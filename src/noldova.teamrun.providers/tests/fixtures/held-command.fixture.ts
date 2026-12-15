/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { once } from "node:events";
import { createServer, type Server, type Socket } from "node:net";

export class HeldCommand implements AsyncDisposable {
  private readonly server: Server;
  private readonly held: Set<Socket> = new Set();
  private released: boolean = false;

  private constructor() {
    this.server = createServer(socket => {
      socket.on("error", () => socket.destroy());
      if (this.released)
        socket.end();
      else
        this.held.add(socket);
    });
  }

  public static async start(): Promise<HeldCommand> {
    const command = new HeldCommand();
    command.server.listen(0, "127.0.0.1");
    await once(command.server, "listening");
    return command;
  }

  public get text(): string {
    const address = this.server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The held command has no port to wait on.");
    return `node -e "require('node:net').connect(${String(address.port)}, '127.0.0.1').resume()"`;
  }

  public release(): void {
    this.released = true;
    for (const socket of this.held)
      socket.end();
    this.held.clear();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    this.release();
    await new Promise<void>(resolve => this.server.close(() => resolve()));
  }
}
