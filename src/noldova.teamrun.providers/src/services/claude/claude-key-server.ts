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
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import type { ApiKeyVendor, Provider } from "@noldova/teamrun.protocol";

import { InvalidOperationException } from "../../exceptions/invalid-operation.exception.js";
import { ClaudeKeyGrant } from "../../models/claude-key-grant.js";
import { Resources } from "../../resources.js";

export class ClaudeKeyServer {
  private readonly apiKeys: IProviderApiKeys | null;
  private readonly folder: string;
  private readonly server: Server;
  private readonly readers: Map<string, () => Promise<string | null>> = new Map();
  private listening: Promise<number> | null = null;
  private host: string = String.empty;

  public constructor(apiKeys: IProviderApiKeys | null, folder: string, server: Server = createServer()) {
    this.apiKeys = apiKeys;
    this.folder = folder;
    this.server = server;
    server.on(Resources.requestEvent, (request: IncomingMessage, response: ServerResponse) => {
      void this.answerAsync(request, response).catch(() => response.destroy());
    });
  }

  public async issueAsync(provider: Provider | null, vendor: ApiKeyVendor | null): Promise<ClaudeKeyGrant | null> {
    const apiKeys = this.apiKeys;
    if (Object.isNull(provider) || Object.isNull(vendor) || Object.isNull(apiKeys) || Object.isNull(await apiKeys.readAsync(provider, vendor)))
      return null;
    const port = await this.listenAsync();
    const token = randomBytes(Resources.claudeKeyTokenBytes).toString(Resources.hexEncoding);
    const tokenFile = join(await mkdtemp(join(this.folder, Resources.claudeKeyFolderPrefix)), Resources.claudeKeyTokenFile);
    await writeFile(tokenFile, token, { flag: Resources.newFileFlag, mode: Resources.ownerOnlyFileMode });
    this.readers.set(token, () => apiKeys.readAsync(provider, vendor));
    return new ClaudeKeyGrant(port, token, tokenFile);
  }

  public readAsync(provider: Provider, vendor: ApiKeyVendor): Promise<string | null> {
    return Object.isNull(this.apiKeys) ? Promise.resolve(null) : this.apiKeys.readAsync(provider, vendor);
  }

  public async revokeAsync(grant: ClaudeKeyGrant | null): Promise<void> {
    if (Object.isNull(grant))
      return;
    this.readers.delete(grant.token);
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

  private async answerAsync(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const token = Resources.claudeKeyBearerPattern.exec(request.headers.authorization ?? String.empty)?.[1];
    const read = request.method === Resources.getMethod && request.headers.host === this.host && Object.isUndefined(request.headers.origin)
      && !Object.isUndefined(token) ? this.readers.get(token) : undefined;
    const key = Object.isUndefined(read) ? null : await read();
    if (Object.isNull(key)) {
      response.writeHead(Resources.notFoundStatus).end();
      return;
    }
    response.writeHead(Resources.okStatus, Resources.claudeKeyHeaders).end(key);
  }
}
