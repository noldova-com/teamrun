/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Server } from "node:http";
import type { AddressInfo } from "node:net";

import "@noldova/context.core";

export class HeldPortServer extends Server {
  private static readonly ADDRESS: string = "127.0.0.1";

  public port: number = 0;

  private constructor() {
    super();
  }

  public static async holdAsync(): Promise<HeldPortServer> {
    const server = new HeldPortServer();
    await server.bindAsync();
    return server;
  }

  public override listen(port?: unknown, _address?: unknown, done?: unknown): this {
    const isHeld = this.listening && port === this.port;
    queueMicrotask(() => {
      if (!isHeld)
        this.emit("error", new Error(`The server doesn't hold port ${String(port)}.`));
      else if (typeof done === "function")
        done();
    });
    return this;
  }

  public async releaseAsync(): Promise<void> {
    if (!this.listening)
      return;
    this.closeAllConnections();
    await new Promise<void>(resolve => this.close(() => resolve()));
  }

  private async bindAsync(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.once("error", reject);
      super.listen(0, HeldPortServer.ADDRESS, () => {
        this.off("error", reject);
        resolve();
      });
    });
    this.port = (this.address() as AddressInfo).port;
  }
}
