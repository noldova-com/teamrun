/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { appendFileSync } from "node:fs";
import { Server } from "node:http";
import type { Socket } from "node:net";

import type { IViteDevServer } from "./interfaces/i-vite-dev-server.ts";

export class KeptConnections {
  public static readonly KEEP_ALIVE: number = 600_000;

  private static readonly NAME: string = "noldova-kept-connections";

  public readonly name: string = KeptConnections.NAME;
  public readonly configureServer: (server: IViteDevServer) => void = server => {
    if (server.httpServer instanceof Server) {
      const http = server.httpServer;
      if (process.env["NOLDOVA_PROBE_DEFAULT"] !== "1")
        http.keepAliveTimeout = KeptConnections.KEEP_ALIVE;
      const file = new URL("../../_build/probe-connections.log", import.meta.url);
      const log = (line: string): void => appendFileSync(file, `${Date.now()} ${String(http.address()?.toString() ?? "")} ${JSON.stringify(http.address())} ${line}\n`);
      const ids = new WeakMap<Socket, number>();
      const last = new WeakMap<Socket, number>();
      let id = 0;
      http.on("request", (request, response) => {
        response.once("finish", () => last.set(request.socket, Date.now()));
      });
      http.on("connection", (socket: Socket) => {
        ids.set(socket, ++id);
        last.set(socket, Date.now());
        log(`open ${id} keepAlive=${http.keepAliveTimeout}`);
        socket.once("close", () => log(`close ${ids.get(socket)} idle=${Date.now() - (last.get(socket) ?? 0)}`));
      });
    }
  };
}
