/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { statSync } from "node:fs";
import "@noldova/context.core";

import { ExecutableSource } from "../../enums/executable-source.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import type { AntigravityServer } from "../../models/antigravity-server.js";
import { FoundServer } from "../../models/found-server.js";

export class AntigravityServerChoice {
  private readonly find: (chosen: string | null) => readonly AntigravityServer[];
  private found: FoundServer | null = null;
  private readonly reading: AsyncLocalStorage<boolean> = new AsyncLocalStorage<boolean>();

  public constructor(find: (chosen: string | null) => readonly AntigravityServer[]) {
    this.find = find;
  }

  public locate(chosen: string | null): AntigravityServer | null {
    const servers = this.find(chosen);
    const own = AntigravityServerChoice.ownOf(servers);
    const managed = servers.find(t => t.source === ExecutableSource.Managed);
    if (Object.isNull(own))
      return Object.isUndefined(managed) ? null : managed;
    const found = this.foundAt(own.command.executable);
    const accepted = !Object.isNull(found) && AntigravityRelease.accepts(found.version);
    return Object.isUndefined(managed) || this.reading.getStore() === true || accepted ? own : managed;
  }

  public current(): FoundServer | null {
    const own = AntigravityServerChoice.ownOf(this.find(null));
    return Object.isNull(own) ? null : this.foundAt(own.command.executable);
  }

  public async readAsync(readVersion: () => Promise<string | null>): Promise<FoundServer | null> {
    const own = AntigravityServerChoice.ownOf(this.find(null));
    if (Object.isNull(own))
      return null;
    const path = own.command.executable;
    const known = this.foundAt(path);
    if (!Object.isNull(known))
      return known;
    const stamp = AntigravityServerChoice.stampOf(path);
    const version = await this.reading.run(true, readVersion).catch(() => null);
    const found = new FoundServer(path, stamp, version);
    this.found = found;
    return found;
  }

  private foundAt(path: string): FoundServer | null {
    return Object.isNull(this.found) || this.found.path !== path || this.found.stamp !== AntigravityServerChoice.stampOf(path) ? null : this.found;
  }

  private static ownOf(servers: readonly AntigravityServer[]): AntigravityServer | null {
    const own = servers.find(t => t.source !== ExecutableSource.Managed);
    return Object.isUndefined(own) ? null : own;
  }

  private static stampOf(path: string): number {
    try {
      return statSync(path).mtimeMs;
    }
    catch {
      return Number.NaN;
    }
  }
}
