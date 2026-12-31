/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { type Server, createServer } from "node:net";

import "@noldova/context.core";

import { FreeTestPortsException } from "./free-test-ports.exception.ts";

export class FreeTestPorts {
  private static readonly ATTEMPTS: number = 20;
  private static readonly HIGHEST_FIRST: number = 65_532;
  private static readonly TAKEN_CODES: readonly string[] = ["EADDRINUSE", "EACCES", "ERR_SOCKET_BAD_PORT"];
  private readonly host: string;
  private readonly create: () => Server;

  public constructor(host: string, create: () => Server = createServer) {
    this.host = host;
    this.create = create;
  }

  public async pairAsync(): Promise<number> {
    for (let attempt = 0; attempt < FreeTestPorts.ATTEMPTS; attempt++) {
      const first = await this.listenAsync(0);
      let port: number;
      let next: Server | null;
      try {
        port = FreeTestPorts.portOf(first);
        next = port > FreeTestPorts.HIGHEST_FIRST ? null : await this.tryListenAsync(port + 1);
      }
      finally {
        await FreeTestPorts.closeAsync(first);
      }
      if (!Object.isNull(next)) {
        await FreeTestPorts.closeAsync(next);
        return port;
      }
    }
    throw new FreeTestPortsException(FreeTestPorts.formatNoPair(this.host));
  }

  private static formatNoPair(host: string): string {
    return `No free port on ${host} had its next port free too, in ${String(FreeTestPorts.ATTEMPTS)} tries: the Vitest servers need both.`;
  }

  private async listenAsync(port: number): Promise<Server> {
    const server = this.create();
    server.listen(port, this.host);
    await once(server, "listening");
    return server;
  }

  private async tryListenAsync(port: number): Promise<Server | null> {
    try {
      return await this.listenAsync(port);
    }
    catch (error) {
      if (FreeTestPorts.isTaken(error))
        return null;
      throw error;
    }
  }

  private static isTaken(error: unknown): boolean {
    return error instanceof Error && "code" in error && FreeTestPorts.TAKEN_CODES.includes(String(error.code));
  }

  private static portOf(server: Server): number {
    const address = server.address();
    if (Object.isNull(address) || Object.isString(address))
      throw new FreeTestPortsException(`The port probe on ${String(address)} has no port.`);
    return address.port;
  }

  private static async closeAsync(server: Server): Promise<void> {
    server.close();
    await once(server, "close");
  }
}
