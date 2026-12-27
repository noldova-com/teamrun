/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IncomingMessage, request as openHttp } from "node:http";
import { request as openHttps } from "node:https";
import { Readable } from "node:stream";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { LocalResources } from "./local-resources.js";

export class LocalHttpRequest {
  public static async sendAsync(address: string | URL, method: string, sent: RequestInit["headers"], body: string | null, signal: AbortSignal): Promise<Response> {
    const url = new URL(address);
    const { promise, resolve, reject } = Promise.withResolvers<Response>();
    const open = url.protocol === Resources.httpsProtocol ? openHttps : openHttp;
    const request = open(url, { agent: false, method, headers: Object.fromEntries(new Headers(sent)), signal },
      message => {
        try {
          resolve(LocalHttpRequest.responseOf(message));
        }
        catch (error) {
          message.destroy();
          reject(new Error(LocalResources.formatUnreadable(Number(message.statusCode)), { cause: error }));
        }
      });
    request.on(Resources.errorEvent, (error: NodeJS.ErrnoException) =>
      reject(signal.aborted ? signal.reason : new Error(LocalResources.formatUnanswered(String(error.code)), { cause: error })));
    request.end(body);
    return await promise;
  }

  private static responseOf(message: IncomingMessage): Response {
    const status = Number(message.statusCode);
    const headers = Object.fromEntries(Object.entries(message.headers).map(([name, value]) => [name, String(value)]));
    if (!LocalResources.emptyStatuses.includes(status))
      return new Response(Readable.toWeb(message), { status, headers });
    message.resume();
    return new Response(null, { status, headers });
  }
}
