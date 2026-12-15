/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { createServer } from "node:net";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { HeldPortServer } from "./held-port-server.fixture.js";

@TestClass
export class HeldPortServerTests {
  @TestMethod
  public async holdsItsPortFromTheStartAndListensOnNoOther(): Promise<void> {
    const server = await HeldPortServer.holdAsync();
    const other = createServer();
    try {
      const failed = once(other, "error");
      other.listen(server.port, "127.0.0.1");
      const [taken] = await failed;
      const listening = new Promise<void>(resolve => server.listen(server.port, "127.0.0.1", resolve));
      await listening;
      const refusing = once(server, "error");
      server.listen(server.port - 1, "127.0.0.1");
      const [refused] = await refusing;

      Assert.areEqual("EADDRINUSE", (taken as NodeJS.ErrnoException).code);
      Assert.isTrue(server.listening);
      Assert.areEqual(`The server doesn't hold port ${server.port - 1}.`, String((refused as Error).message));
    }
    finally {
      other.close();
      await server.releaseAsync();
    }
  }

  @TestMethod
  public async letsItsPortGoOnceAndListensOnItNoMore(): Promise<void> {
    const server = await HeldPortServer.holdAsync();

    await server.releaseAsync();
    await server.releaseAsync();
    const refusing = once(server, "error");
    server.listen(server.port);
    const [refused] = await refusing;

    Assert.isFalse(server.listening);
    Assert.areEqual(`The server doesn't hold port ${server.port}.`, String((refused as Error).message));
  }
}
