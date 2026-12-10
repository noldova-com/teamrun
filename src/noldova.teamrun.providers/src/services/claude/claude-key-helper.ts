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

import type { IClaudeKeyHelperHost } from "../../interfaces/i-claude-key-helper-host.js";
import { Resources } from "../../resources.js";

export class ClaudeKeyHelper {
  private readonly host: IClaudeKeyHelperHost;

  public constructor(host: IClaudeKeyHelperHost = process) {
    this.host = host;
  }

  public async runAsync(main: boolean, args: readonly string[]): Promise<void> {
    if (!main)
      return;
    const key = args.length === 2 ? await ClaudeKeyHelper.readAsync(Number(args[0]), args[1]!).catch(() => null) : null;
    if (Object.isNull(key)) {
      this.host.exit(Resources.claudeKeyHelperFailedExit);
      return;
    }
    this.host.stdout.write(key);
  }

  private static async readAsync(port: number, tokenFile: string): Promise<string | null> {
    const token = (await readFile(tokenFile, Resources.utf8Encoding)).trim();
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const headers = { [Resources.authorizationHeader]: Resources.formatBearerValue(token) };
      get({ host: Resources.loopbackAddress, port, path: Resources.claudeKeyPath, headers }, resolve).once(Resources.errorEvent, reject);
    });
    response.setEncoding(Resources.utf8Encoding);
    let body = String.empty;
    for await (const chunk of response)
      body += String(chunk);
    return response.statusCode === Resources.okStatus && body.length > 0 ? body : null;
  }
}
