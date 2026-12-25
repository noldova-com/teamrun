/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolCall } from "@noldova/desktop.runtime";
import type { PageAuthor } from "@noldova/teamrun.protocol";

export interface IPagesHost {
  chatOf(call: ToolCall): string;

  folderOf(call: ToolCall): string;

  extraFoldersOfAsync(call: ToolCall): Promise<readonly string[]>;

  authorOf(call: ToolCall): PageAuthor;

  findOwnFiles(dataDirectory: string, names: readonly string[]): string | null;

  isHeld(path: string): boolean;

  hasChatAsync(chatId: string): Promise<boolean>;

  deletedChatsAsync(): Promise<readonly string[]>;

  pagesRemovedAsync(chatId: string): Promise<void>;
}
