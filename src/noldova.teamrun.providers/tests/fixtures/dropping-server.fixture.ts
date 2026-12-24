/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer } from "node:http";
import { createSecureServer, type Http2SecureServer } from "node:http2";
import type { AddressInfo, Server, Socket } from "node:net";
import { getCACertificates, setDefaultCACertificates } from "node:tls";

import { SelfSignedCertificate } from "./self-signed-certificate.fixture.js";

export class DroppingServer implements AsyncDisposable {
  private readonly server: Server;
  private readonly protocol: string;
  private readonly trusted: readonly string[] = getCACertificates("default");
  private readonly sockets: Set<Socket> = new Set();
  private readonly answered: WeakSet<object> = new WeakSet();
  private readonly drops: (isKept: boolean) => boolean;

  public readonly versions: string[] = [];
  public dropped: number = 0;

  private constructor(speaksHttp2: boolean, drops: (isKept: boolean) => boolean) {
    this.drops = drops;
    this.protocol = speaksHttp2 ? "https:" : "http:";
    this.server = speaksHttp2 ? this.secured()
      : createServer({ keepAliveTimeout: 0 }, (request, response) => this.answer(request.httpVersion, request.socket, () => response.end("a release")));
    this.server.on("connection", (socket: Socket) => this.sockets.add(socket));
  }

  public static async start(speaksHttp2: boolean, drops: (isKept: boolean) => boolean): Promise<DroppingServer> {
    const host = new DroppingServer(speaksHttp2, drops);
    await new Promise<void>(resolve => host.server.listen(0, "localhost", resolve));
    return host;
  }

  public url(path: string): string {
    return `${this.protocol}//localhost:${(this.server.address() as AddressInfo).port}${path}`;
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    setDefaultCACertificates(this.trusted);
    const closed = new Promise(resolve => this.server.close(resolve));
    this.dropAll();
    await closed;
  }

  private secured(): Http2SecureServer {
    const { key, certificate } = new SelfSignedCertificate();
    setDefaultCACertificates([...this.trusted, certificate]);
    return createSecureServer({ key, cert: certificate }, (request, response) =>
      this.answer(request.httpVersion, request.stream.session ?? request.stream, () => response.end("a release")));
  }

  private answer(version: string, connection: object, end: () => void): void {
    this.versions.push(version);
    const isKept = this.answered.has(connection);
    this.answered.add(connection);
    if (!this.drops(isKept)) {
      end();
      return;
    }
    this.dropped++;
    this.dropAll();
  }

  private dropAll(): void {
    for (const socket of this.sockets)
      socket.destroy();
    this.sockets.clear();
  }
}
