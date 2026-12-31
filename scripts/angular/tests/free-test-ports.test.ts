/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { type AddressInfo, Server, createServer } from "node:net";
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

class ServerOnPort extends Server {
  private readonly port: number;

  public constructor(port: number) {
    super();
    this.port = port;
  }

  public override address(): AddressInfo {
    return { address: "127.0.0.1", family: "IPv4", port: this.port };
  }
}

describe("FreeTestPorts", () => {
  it("gives a port the system chose whose next port is free too, and frees both", async () => {
    const port = await new FreeTestPorts("localhost").pairAsync();

    assert.deepEqual([port > 0, await PortListening.canListenAsync(port), await PortListening.canListenAsync(port + 1)], [true, true, true]);
  });

  for (const port of [65_533, 65_534])
    it(`asks again when the system chose ${String(port)}, since a server on 65534 makes Windows refuse a later connection`, async () => {
      const chosen: Server[] = [new ServerOnPort(port)];

      const given = await new FreeTestPorts("127.0.0.1", () => chosen.pop() ?? createServer()).pairAsync();

      assert.equal(chosen.length, 0);
      assert.ok(given < 65_533, String(given));
    });

  it("passes on the system's failure to listen on a host the machine doesn't have", async () => {
    await assert.rejects(new FreeTestPorts("192.0.2.1").pairAsync(), { code: "EADDRNOTAVAIL" });
  });
});
