/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { writeFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";

import { StdioMcpServer } from "./stdio-mcp-server.fixture.js";
import { Wait } from "./wait.fixture.js";

export class ServerLives implements AsyncDisposable {
  private static readonly PATIENCE: number = 20_000;
  private readonly lives: Socket[] = [];
  private readonly server: Server;

  private constructor() {
    this.server = createServer(life => {
      this.lives.push(life);
      life.on("error", () => undefined);
      life.resume();
    });
  }

  public static async startAsync(): Promise<ServerLives> {
    const lives = new ServerLives();
    await new Promise<void>(resolve => lives.server.listen(0, "127.0.0.1", resolve));
    return lives;
  }

  public follow(record: string): void {
    const address = this.server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new Error("The servers' lives have no port.");
    writeFileSync(StdioMcpServer.addressOf(record), String(address.port));
  }

  public isRunning(index: number): boolean {
    return this.lives[index]?.closed !== true;
  }

  public endedAsync(index: number): Promise<void> {
    return Wait.until(() => !this.isRunning(index), `Server ${index + 1} of ${this.lives.length} started ones didn't end.`, ServerLives.PATIENCE);
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    const closed = new Promise<void>(resolve => this.server.close(() => resolve()));
    for (const life of this.lives)
      life.destroy();
    await closed;
  }
}
