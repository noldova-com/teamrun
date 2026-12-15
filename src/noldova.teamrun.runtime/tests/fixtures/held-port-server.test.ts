/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type Server } from "node:net";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { HeldPortServer } from "./held-port-server.fixture.js";

@TestClass
export class HeldPortServerTests {
  private static readonly ADDRESS: string = "127.0.0.1";
  private static readonly LISTENING: string = "listening";

  @TestMethod
  public async holdsItsPortFromTheStartAndListensOnNoOther(): Promise<void> {
    const server = await HeldPortServer.holdAsync();
    const other = createServer();
    try {
      Assert.areEqual(`listen EADDRINUSE: address already in use 127.0.0.1:${server.port}`, await HeldPortServerTests.listenAsync(other, server.port));
      Assert.areEqual(HeldPortServerTests.LISTENING, await HeldPortServerTests.listenAsync(server, server.port));
      Assert.areEqual(`The server doesn't hold port ${server.port - 1}.`, await HeldPortServerTests.listenAsync(server, server.port - 1));
      Assert.isTrue(server.listening);
    }
    finally {
      await new Promise<void>(resolve => other.close(() => resolve()));
      await server.releaseAsync();
    }
  }

  @TestMethod
  public async letsItsPortGoOnceAndListensOnItNoMore(): Promise<void> {
    const server = await HeldPortServer.holdAsync();

    await server.releaseAsync();
    await server.releaseAsync();

    Assert.areEqual(`The server doesn't hold port ${server.port}.`, await HeldPortServerTests.listenAsync(server, server.port));
    Assert.isFalse(server.listening);
  }

  private static listenAsync(server: Server, port: number): Promise<string> {
    return new Promise<string>(resolve => {
      const fail = (error: Error): void => resolve(error.message);
      server.once("error", fail);
      server.listen(port, HeldPortServerTests.ADDRESS, () => {
        server.off("error", fail);
        resolve(HeldPortServerTests.LISTENING);
      });
    });
  }
}
