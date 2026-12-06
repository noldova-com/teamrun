/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class ChatScratchFolders {
  private readonly root: string;

  public constructor(dataDirectory: string) {
    this.root = join(dataDirectory, Resources.scratchDirectoryName);
  }

  public pathOf(conversationId: string): string {
    return join(this.root, conversationId);
  }

  public prepare(conversationId: string): string {
    const folder = this.pathOf(conversationId);
    mkdirSync(folder, { recursive: true });
    return folder;
  }

  public list(): readonly string[] {
    if (!existsSync(this.root))
      return [];
    return readdirSync(this.root, { withFileTypes: true }).filter(t => t.isDirectory()).map(t => t.name);
  }

  public remove(conversationId: string): void {
    rmSync(this.pathOf(conversationId), { recursive: true, force: true, maxRetries: Resources.removeRetries });
  }
}
