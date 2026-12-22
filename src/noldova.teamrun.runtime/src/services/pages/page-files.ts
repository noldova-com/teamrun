/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import "@noldova/context.core";
import { OwnFiles } from "@noldova/teamrun.core";

import { PagesResources } from "./pages-resources.js";

export class PageFiles {
  private readonly root: string;

  public constructor(dataDirectory: string) {
    this.root = join(dataDirectory, PagesResources.directoryName);
  }

  public pathOf(chatId: string, pageId: string): string {
    return join(this.root, chatId, `${pageId}${PagesResources.fileExtension}`);
  }

  public write(chatId: string, pageId: string, html: string): void {
    mkdirSync(join(this.root, chatId), { recursive: true });
    writeFileSync(this.pathOf(chatId, pageId), html);
  }

  public remove(chatId: string): void {
    const folder = OwnFiles.find(dirname(this.root), [PagesResources.directoryName, chatId]);
    if (!Object.isNull(folder))
      rmSync(folder, { recursive: true, force: true, maxRetries: PagesResources.removeRetries });
  }
}
