/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createSocket, type Socket } from "node:dgram";
import { once } from "node:events";
import { createServer } from "node:net";

export class ReservedPort implements AsyncDisposable {
  public static readonly LOWEST: number = 10_000;
  public static readonly HIGHEST: number = 19_999;
  private static readonly ADDRESS: string = "127.0.0.1";
  private static readonly CHOICES: number = 20;

  public readonly port: number;
  private readonly holder: Socket;

  private constructor(port: number, holder: Socket) {
    this.port = port;
    this.holder = holder;
  }

  public static async takeAsync(choices: readonly number[] = ReservedPort.choose()): Promise<ReservedPort> {
    for (const port of choices) {
      const holder = await ReservedPort.holdAsync(port);
      if (Object.isNull(holder))
        continue;
      if (await ReservedPort.isFreeAsync(port))
        return new ReservedPort(port, holder);
      await ReservedPort.closeAsync(holder);
    }
    throw new Error(`None of the ports ${choices.join(", ")} is free.`);
  }

  public static choose(): readonly number[] {
    const count = ReservedPort.HIGHEST - ReservedPort.LOWEST + 1;
    return Array.from({ length: ReservedPort.CHOICES }, () => ReservedPort.LOWEST + Math.floor(Math.random() * count));
  }

  public [Symbol.asyncDispose](): Promise<void> {
    return ReservedPort.closeAsync(this.holder);
  }

  private static async holdAsync(port: number): Promise<Socket | null> {
    const holder = createSocket("udp4");
    try {
      holder.bind({ port, address: ReservedPort.ADDRESS, exclusive: true });
      await once(holder, "listening");
      return holder;
    }
    catch {
      await ReservedPort.closeAsync(holder);
      return null;
    }
  }

  private static isFreeAsync(port: number): Promise<boolean> {
    return new Promise(resolve => {
      const server = createServer();
      server.once("error", () => resolve(false));
      server.listen(port, ReservedPort.ADDRESS, () => server.close(() => resolve(true)));
    });
  }

  private static closeAsync(holder: Socket): Promise<void> {
    return new Promise(resolve => holder.close(() => resolve()));
  }
}
