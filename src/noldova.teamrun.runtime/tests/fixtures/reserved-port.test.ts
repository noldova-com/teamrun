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

import { ReservedPort } from "./reserved-port.fixture.js";

@TestClass
export class ReservedPortTests {
  @TestMethod
  public async takesAPortBelowThoseTheSystemGivesOutThatAServerCanListenOnAgainAndAgain(): Promise<void> {
    await using reserved = await ReservedPort.takeAsync();

    await ReservedPortTests.listenAsync(reserved.port);
    await ReservedPortTests.listenAsync(reserved.port);

    Assert.isTrue(reserved.port >= ReservedPort.LOWEST && reserved.port <= ReservedPort.HIGHEST, String(reserved.port));
    Assert.isTrue(ReservedPort.HIGHEST < 32_768);
  }

  @TestMethod
  public async skipsAPortAnotherTestHoldsAndOneAServerListensOn(): Promise<void> {
    await using held = await ReservedPort.takeAsync();
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    const served = typeof address === "object" && address !== null ? address.port : 0;

    await using taken = await ReservedPort.takeAsync([held.port, served, ...ReservedPort.choose()]);
    const refused = await Assert.throwsAsync(() => ReservedPort.takeAsync([held.port, served]), Error);
    server.close();
    await once(server, "close");

    Assert.isFalse([held.port, served].includes(taken.port), String(taken.port));
    Assert.areEqual(`None of the ports ${held.port}, ${served} is free.`, refused.message);
  }

  private static async listenAsync(port: number): Promise<void> {
    const server = createServer();
    server.listen(port, "127.0.0.1");
    await once(server, "listening");
    server.close();
    await once(server, "close");
  }
}
