/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { once } from "node:events";
import { Agent, type Server, createServer, get } from "node:http";
import { describe, it } from "node:test";

import "@noldova/context.core";

import type { IViteDevServer } from "../interfaces/i-vite-dev-server.ts";
import { KeptConnections } from "../kept-connections.ts";

class TestDevServer implements IViteDevServer {
  public readonly httpServer: object | null;

  public constructor(httpServer: object | null) {
    this.httpServer = httpServer;
  }
}

class KeepAliveHeader {
  public static async readAsync(server: Server): Promise<string | undefined> {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const agent = new Agent({ keepAlive: true });
    try {
      const address = server.address();
      if (Object.isNull(address) || Object.isString(address))
        throw new Error("The test server is not listening on a port.");
      return await new Promise<string | undefined>((resolve, reject) => {
        get({ host: "127.0.0.1", port: address.port, agent }, response => {
          response.resume();
          response.once("end", () => resolve(response.headersDistinct["keep-alive"]?.join(", ")));
        }).once("error", reject);
      });
    } finally {
      agent.destroy();
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
  }

  public static createAnsweringServer(): Server {
    return createServer((_request, response) => response.end("ok"));
  }
}

describe("KeptConnections", () => {
  it("keeps the test server's idle connections for 10 minutes, as it tells the browser, where Node's default is 5 seconds", async () => {
    const plain = await KeepAliveHeader.readAsync(KeepAliveHeader.createAnsweringServer());
    const kept = KeepAliveHeader.createAnsweringServer();
    new KeptConnections().configureServer(new TestDevServer(kept));

    assert.deepEqual([plain, kept.keepAliveTimeout, await KeepAliveHeader.readAsync(kept)], ["timeout=5", 600_000, "timeout=600"]);
  });

  it("leaves a server alone that has no HTTP server, as Vite's middleware mode has none", () => {
    assert.doesNotThrow(() => new KeptConnections().configureServer(new TestDevServer(null)));
  });
});
