/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import { OwnFiles } from "../removals/own-files.js";

export class ChatScratchFolders {
  private readonly root: string;

  public constructor(dataDirectory: string) {
    this.root = join(dataDirectory, Resources.scratchDirectoryName);
  }

  public pathOf(chatId: string): string {
    return join(this.root, chatId);
  }

  public findOwn(chatId: string): string | null {
    const folder = this.pathOf(chatId);
    try {
      const own = join(realpathSync(dirname(this.root)), Resources.scratchDirectoryName, chatId);
      return realpathSync(folder) === own ? folder : null;
    }
    catch {
      return null;
    }
  }

  public prepare(chatId: string): string {
    const folder = this.pathOf(chatId);
    mkdirSync(folder, { recursive: true });
    return folder;
  }

  public list(): readonly string[] {
    if (!existsSync(this.root))
      return [];
    return readdirSync(this.root, { withFileTypes: true }).filter(t => t.isDirectory()).map(t => t.name);
  }

  public remove(chatId: string): void {
    const folder = OwnFiles.find(dirname(this.root), [Resources.scratchDirectoryName, chatId]);
    if (!Object.isNull(folder))
      rmSync(folder, { recursive: true, force: true, maxRetries: Resources.removeRetries });
  }
}
