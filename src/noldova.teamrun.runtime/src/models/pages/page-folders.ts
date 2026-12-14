/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolCall } from "@noldova/desktop.runtime";

import type { IPagesHost } from "../../interfaces/pages/i-pages-host.js";

export class PageFolders {
  public readonly main: string;
  public readonly extras: readonly string[];

  public constructor(main: string, extras: readonly string[]) {
    this.main = main;
    this.extras = [...extras];
  }

  public get all(): readonly string[] {
    return [this.main, ...this.extras];
  }

  public static async ofAsync(host: IPagesHost, call: ToolCall): Promise<PageFolders> {
    return new PageFolders(host.folderOf(call), await host.extraFoldersOfAsync(call));
  }
}
