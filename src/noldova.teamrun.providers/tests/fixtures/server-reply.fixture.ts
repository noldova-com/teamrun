/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

export class ServerReply {
  public readonly status: number;
  public readonly contentType: string | null;
  public readonly text: string;

  public constructor(status: number, contentType: string | null, text: string) {
    this.status = status;
    this.contentType = contentType;
    this.text = text;
  }

  public send(response: ServerResponse): void {
    response.statusCode = this.status;
    if (!Object.isNull(this.contentType))
      response.setHeader("content-type", this.contentType);
    response.end(this.text);
  }

  public static portOf(server: Server): number {
    const address = server.address();
    if (Object.isNull(address) || typeof address === "string")
      throw new Error("The test server is not listening on a port.");
    return address.port;
  }

  public static async bodyOfAsync(request: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of request)
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    return Buffer.concat(chunks).toString("utf8");
  }
}
