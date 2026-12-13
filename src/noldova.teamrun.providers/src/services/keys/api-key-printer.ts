/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import { get, type IncomingMessage } from "node:http";

import "@noldova/context.core";

import type { IApiKeyPrinterHost } from "../../interfaces/i-api-key-printer-host.js";
import { ApiKeyResources } from "./api-key-resources.js";

export class ApiKeyPrinter {
  private readonly host: IApiKeyPrinterHost;

  public constructor(host: IApiKeyPrinterHost = process) {
    this.host = host;
  }

  public async runAsync(main: boolean, args: readonly string[]): Promise<void> {
    if (!main)
      return;
    const key = args.length === 2 ? await ApiKeyPrinter.readAsync(Number(args[0]), args[1]!).catch(() => null) : null;
    if (Object.isNull(key)) {
      this.host.exit(ApiKeyResources.failedExit);
      return;
    }
    this.host.stdout.write(key);
  }

  private static async readAsync(port: number, tokenFile: string): Promise<string | null> {
    const token = (await readFile(tokenFile, ApiKeyResources.utf8Encoding)).trim();
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const headers = { [ApiKeyResources.authorizationHeader]: ApiKeyResources.formatBearerValue(token) };
      get({ host: ApiKeyResources.loopbackAddress, port, path: ApiKeyResources.keyPath, headers }, resolve).once(ApiKeyResources.errorEvent, reject);
    });
    response.setEncoding(ApiKeyResources.utf8Encoding);
    let body = String.empty;
    for await (const chunk of response)
      body += String(chunk);
    return response.statusCode === ApiKeyResources.okStatus && body.length > 0 ? body : null;
  }
}
