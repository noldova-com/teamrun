/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { type Server, createServer } from "node:net";
import { describe, it } from "node:test";

import "@noldova/context.core";

import { FreeTestPorts } from "../free-test-ports.ts";
import { FreeTestPortsException } from "../free-test-ports.exception.ts";

class CodedError extends Error {
  public readonly code: string;

  public constructor(code: string) {
    super(code);
    this.code = code;
  }
}

class RefusingPorts extends FreeTestPorts {
  public readonly tried: number[] = [];
  private readonly refusals: string[];

  public constructor(attempts: number, refusals: readonly string[]) {
    super("localhost", attempts);
    this.refusals = [...refusals];
  }

  protected override async listenAsync(port: number): Promise<Server> {
    this.tried.push(port);
    const refusal = port === 0 ? undefined : this.refusals.shift();
    if (!Object.isUndefined(refusal))
      throw new CodedError(refusal);
    return await super.listenAsync(port);
  }
}

class AddresslessPorts extends FreeTestPorts {
  protected override listenAsync(): Promise<Server> {
    return Promise.resolve(createServer());
  }
}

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

  it("asks the system again while the next port is in use, refused or past the last port", async () => {
    const ports = new RefusingPorts(4, ["EADDRINUSE", "EACCES", "ERR_SOCKET_BAD_PORT"]);

    const port = await ports.pairAsync();

    assert.deepEqual([ports.tried.filter(t => t === 0).length, ports.tried.at(-1)], [4, port + 1]);
  });

  it("fails naming the host and its tries when no next port is free in them", async () => {
    const ports = new RefusingPorts(2, ["EADDRINUSE", "EADDRINUSE"]);

    await assert.rejects(ports.pairAsync(), new FreeTestPortsException(FreeTestPorts.formatNoPair("localhost", 2)));
    assert.deepEqual(ports.tried.filter(t => t === 0).length, 2);
  });

  it("passes on a failure that isn't a taken port", async () => {
    await assert.rejects(new RefusingPorts(2, ["EPERM"]).pairAsync(), { message: "EPERM" });
  });

  it("fails when the system gives the probe no port", async () => {
    await assert.rejects(new AddresslessPorts("localhost").pairAsync(), FreeTestPortsException);
  });
});
