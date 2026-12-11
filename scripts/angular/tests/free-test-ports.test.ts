/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { FreeTestPorts } from "../free-test-ports.ts";

class PortListening {
  public static async canListenAsync(port: number): Promise<boolean> {
    const server = createServer();
    server.listen(port, "localhost");
    try {
      await once(server, "listening");
      server.close();
      await once(server, "close");
      return true;
    }
    catch {
      return false;
    }
  }
}

describe("FreeTestPorts", () => {
  it("gives a port the system chose whose next port is free too, and frees both", async () => {
    const port = await new FreeTestPorts("localhost").pairAsync();

    assert.deepEqual([port > 0, await PortListening.canListenAsync(port), await PortListening.canListenAsync(port + 1)], [true, true, true]);
  });

  it("passes on the system's failure to listen on a host the machine doesn't have", async () => {
    await assert.rejects(new FreeTestPorts("192.0.2.1").pairAsync(), { code: "EADDRNOTAVAIL" });
  });
});
