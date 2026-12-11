/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";
import { chmod, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { ClaudeKeyGrant } from "../../models/claude-key-grant.js";
import { Resources } from "../../resources.js";

export class ClaudeKeyServer {
  private readonly folder: string;
  private readonly server: Server;
  private readonly keys: Map<string, string> = new Map();
  private listening: Promise<number> | null = null;
  private host: string = String.empty;

  public constructor(folder: string, server: Server = createServer()) {
    this.folder = folder;
    this.server = server;
    server.on(Resources.requestEvent, (request: IncomingMessage, response: ServerResponse) => this.answer(request, response));
  }

  public async issueAsync(key: string): Promise<ClaudeKeyGrant> {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.keyParameterName);
    const port = await this.listenAsync();
    const token = randomBytes(Resources.claudeKeyTokenBytes).toString(Resources.hexEncoding);
    const tokenFile = join(await mkdtemp(join(this.folder, Resources.claudeKeyFolderPrefix)), Resources.claudeKeyTokenFile);
    await writeFile(tokenFile, token, { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode });
    this.keys.set(token, key);
    return new ClaudeKeyGrant(port, token, tokenFile);
  }

  public async revokeAsync(grant: ClaudeKeyGrant | null): Promise<void> {
    if (Object.isNull(grant))
      return;
    this.keys.delete(grant.token);
    await rm(dirname(grant.tokenFile), { recursive: true, force: true });
  }

  private listenAsync(): Promise<number> {
    this.listening ??= this.startAsync();
    return this.listening;
  }

  private async startAsync(): Promise<number> {
    await mkdir(this.folder, { recursive: true, mode: Resources.ownerOnlyFolderMode });
    await chmod(this.folder, Resources.ownerOnlyFolderMode);
    for (const entry of (await readdir(this.folder)).filter(t => t.startsWith(Resources.claudeKeyFolderPrefix)))
      await rm(join(this.folder, entry), { recursive: true, force: true });
    return await new Promise<number>((resolve, reject) => {
      this.server.on(Resources.errorEvent, reject);
      this.server.listen(0, Resources.loopbackAddress, () => {
        this.server.unref();
        const address = this.server.address();
        if (Object.isNull(address) || Object.isString(address)) {
          reject(new InvalidOperationException(Resources.claudeKeyServerWithoutPort));
          return;
        }
        this.host = Resources.formatLoopbackHost(address.port);
        resolve(address.port);
      });
    });
  }

  private answer(request: IncomingMessage, response: ServerResponse): void {
    const token = Resources.claudeKeyBearerPattern.exec(request.headers.authorization ?? String.empty)?.[1];
    const key = request.method === Resources.getMethod && request.headers.host === this.host && Object.isUndefined(request.headers.origin)
      && !Object.isUndefined(token) ? this.keys.get(token) : undefined;
    if (Object.isUndefined(key)) {
      response.writeHead(Resources.notFoundStatus).end();
      return;
    }
    response.writeHead(Resources.okStatus, Resources.claudeKeyHeaders).end(key);
  }
}
