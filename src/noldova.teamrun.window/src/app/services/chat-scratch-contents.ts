/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { ChatScratch, ChatScratchCleanResult } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IScratchContents } from "../interfaces/i-scratch-contents";
import { ConfirmRequest } from "../models/confirm-request";
import { ScratchRow } from "../models/scratch-row";
import { ScratchFolders } from "./scratch-folders";

export class ChatScratchContents implements IScratchContents {
  public readonly title: string = Resources.scratchFolderTitle;
  public readonly explanation: string = Resources.scratchExplanation;
  private readonly folders: ScratchFolders;
  private readonly chatId: string;

  public constructor(context: IWindowPartContext, chatId: string) {
    this.folders = new ScratchFolders(context);
    this.chatId = chatId;
  }

  public readAsync(signal: AbortSignal): Promise<ChatScratch> {
    return this.folders.readAsync(this.chatId, signal);
  }

  public measureAsync(name: string, signal: AbortSignal): Promise<number> {
    return this.folders.measureAsync(this.chatId, name, signal);
  }

  public cleanAsync(names: readonly string[]): Promise<ChatScratchCleanResult> {
    return this.folders.cleanAsync(this.chatId, names);
  }

  public questionOf(rows: readonly ScratchRow[], isAll: boolean): ConfirmRequest {
    const size = rows.some(t => Object.isNull(t.size)) ? null : Resources.formatFileSize(ScratchRow.sizeOf(rows));
    return new ConfirmRequest(isAll ? Resources.scratchMoveAllTitle : Resources.formatScratchMoveTitle(rows.length),
      isAll ? Resources.formatScratchMoveAllText(rows.length, size) : Resources.formatScratchMoveText(rows.map(t => t.label), size),
      Resources.scratchMoveConfirmLabel);
  }
}
