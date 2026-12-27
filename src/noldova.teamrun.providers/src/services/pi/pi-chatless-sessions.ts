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

  public constructor(folder: string) {
    this.folder = folder;
  }

  public add(sessionFile: string): void {
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(this.markOf(sessionFile), sessionFile, { mode: 0o600 });
  }

  public has(sessionFile: string): boolean {
    return existsSync(this.markOf(sessionFile));
  }

  public remove(sessionFile: string): void {
    rmSync(this.markOf(sessionFile), { force: true });
  }

  private markOf(sessionFile: string): string {
    return join(this.folder, createHash(Resources.sha256Algorithm).update(sessionFile).digest("hex"));
  }
}
