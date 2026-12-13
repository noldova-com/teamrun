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

import type { IClaudeKeyPrinterHost } from "../../interfaces/i-claude-key-printer-host.js";
import { ClaudeKeyResources } from "./claude-key-resources.js";

export class ClaudeKeyPrinter {
  private readonly host: IClaudeKeyPrinterHost;

  public constructor(host: IClaudeKeyPrinterHost = process) {
    this.host = host;
  }

  public async runAsync(main: boolean, args: readonly string[]): Promise<void> {
    if (!main)
      return;
    const key = args.length === 2 ? await ClaudeKeyPrinter.readAsync(Number(args[0]), args[1]!).catch(() => null) : null;
    if (Object.isNull(key)) {
      this.host.exit(ClaudeKeyResources.failedExit);
      return;
    }
    this.host.stdout.write(key);
  }

  private static async readAsync(port: number, tokenFile: string): Promise<string | null> {
    const token = (await readFile(tokenFile, ClaudeKeyResources.utf8Encoding)).trim();
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const headers = { [ClaudeKeyResources.authorizationHeader]: ClaudeKeyResources.formatBearerValue(token) };
      get({ host: ClaudeKeyResources.loopbackAddress, port, path: ClaudeKeyResources.keyPath, headers }, resolve).once(ClaudeKeyResources.errorEvent, reject);
    });
    response.setEncoding(ClaudeKeyResources.utf8Encoding);
    let body = String.empty;
    for await (const chunk of response)
      body += String(chunk);
    return response.statusCode === ClaudeKeyResources.okStatus && body.length > 0 ? body : null;
  }
}
