/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class PiChatlessSessions {
  private readonly folder: string;
  private readonly kept: Set<string> = new Set();

  public constructor(folder: string) {
    this.folder = folder;
  }

  public add(sessionFile: string): void {
    this.kept.delete(sessionFile);
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(this.markOf(sessionFile), sessionFile, { mode: 0o600 });
  }

  public has(sessionFile: string): boolean {
    if (this.kept.has(sessionFile))
      this.remove(sessionFile);
    return !this.kept.has(sessionFile) && existsSync(this.markOf(sessionFile));
  }

  public remove(sessionFile: string): void {
    try {
      rmSync(this.markOf(sessionFile), { force: true });
      this.kept.delete(sessionFile);
    }
    catch {
      this.kept.add(sessionFile);
    }
  }

  private markOf(sessionFile: string): string {
    return join(this.folder, createHash(Resources.sha256Algorithm).update(sessionFile).digest("hex"));
  }
}
