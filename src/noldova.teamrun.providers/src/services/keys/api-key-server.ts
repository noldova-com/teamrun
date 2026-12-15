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
import { ApiKeyGrant } from "../../models/api-key-grant.js";
import { Resources } from "../../resources.js";

export class ApiKeyServer {
  private readonly folder: string;
  private readonly server: Server;
  readonly #keys: Map<string, () => Promise<string | null>> = new Map();
  private listening: Promise<number> | null = null;
  private host: string = String.empty;

  public constructor(folder: string, server: Server = createServer()) {
    this.folder = folder;
    this.server = server;
    server.on(Resources.requestEvent, (request: IncomingMessage, response: ServerResponse) => this.answer(request, response));
  }

  public async issueAsync(key: string): Promise<ApiKeyGrant> {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.keyParameterName);
    return await this.issueReadingAsync(() => Promise.resolve(key));
  }

  public async issueReadingAsync(read: () => Promise<string | null>): Promise<ApiKeyGrant> {
    const port = await this.listenAsync();
    const token = randomBytes(Resources.apiKeyTokenBytes).toString(Resources.hexEncoding);
    const tokenFile = join(await mkdtemp(join(this.folder, Resources.apiKeyFolderPrefix)), Resources.apiKeyTokenFile);
    await writeFile(tokenFile, token, { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode });
    this.#keys.set(token, read);
    return new ApiKeyGrant(port, token, tokenFile);
  }

  public async revokeAsync(grant: ApiKeyGrant | null): Promise<void> {
    if (Object.isNull(grant))
      return;
    this.#keys.delete(grant.token);
    await rm(dirname(grant.tokenFile), { recursive: true, force: true });
  }

  private listenAsync(): Promise<number> {
    this.listening ??= this.startAsync();
    return this.listening;
  }

  private async startAsync(): Promise<number> {
    await mkdir(this.folder, { recursive: true, mode: Resources.ownerOnlyFolderMode });
    await chmod(this.folder, Resources.ownerOnlyFolderMode);
    for (const entry of (await readdir(this.folder)).filter(t => t.startsWith(Resources.apiKeyFolderPrefix)))
      await rm(join(this.folder, entry), { recursive: true, force: true });
    return await new Promise<number>((resolve, reject) => {
      this.server.on(Resources.errorEvent, reject);
      this.server.listen(0, Resources.loopbackAddress, () => {
        this.server.unref();
        const address = this.server.address();
        if (Object.isNull(address) || Object.isString(address)) {
          reject(new InvalidOperationException(Resources.apiKeyServerWithoutPort));
          return;
        }
        this.host = Resources.formatLoopbackHost(address.port);
        resolve(address.port);
      });
    });
  }

  private answer(request: IncomingMessage, response: ServerResponse): void {
    const token = Resources.apiKeyBearerPattern.exec(request.headers.authorization ?? String.empty)?.[1];
    const read = request.method === Resources.getMethod && request.headers.host === this.host && Object.isUndefined(request.headers.origin)
      && !Object.isUndefined(token) ? this.#keys.get(token) : undefined;
    if (Object.isUndefined(token) || Object.isUndefined(read)) {
      response.writeHead(Resources.notFoundStatus).end();
      return;
    }
    void this.answerAsync(token, read, response);
  }

  private async answerAsync(token: string, read: () => Promise<string | null>, response: ServerResponse): Promise<void> {
    let key: string | null;
    try {
      key = await read();
    }
    catch {
      key = null;
    }
    if (Object.isNull(key) || String.isNullOrWhitespace(key) || this.#keys.get(token) !== read) {
      response.writeHead(Resources.notFoundStatus).end();
      return;
    }
    response.writeHead(Resources.okStatus, Resources.apiKeyHeaders).end(key);
  }
}
