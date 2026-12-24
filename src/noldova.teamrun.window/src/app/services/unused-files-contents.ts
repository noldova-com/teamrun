/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { ChatScratch, type ChatScratchCleanResult, ScratchItem, type UnusedFilesKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IScratchContents } from "../interfaces/i-scratch-contents";
import { ConfirmRequest } from "../models/confirm-request";
import { ScratchRow } from "../models/scratch-row";
import { ScratchFolders } from "./scratch-folders";

export class UnusedFilesContents implements IScratchContents {
  public readonly title: string;
  public readonly explanation: string = Resources.unusedFilesExplanation;
  private readonly folders: ScratchFolders;
  private readonly kind: UnusedFilesKind;
  private files: ReadonlyMap<string, number> = new Map();
  private sizes: ReadonlyMap<string, number> = new Map();

  public constructor(context: IWindowPartContext, kind: UnusedFilesKind) {
    this.title = Resources.unusedFilesLabels[kind];
    this.folders = new ScratchFolders(context);
    this.kind = kind;
  }

  public async readAsync(signal: AbortSignal): Promise<ChatScratch> {
    const { path, items } = await this.folders.readUnusedAsync(this.kind, signal);
    this.files = new Map(items.map(t => [t.name, t.files]));
    this.sizes = new Map(items.map(t => [t.name, t.size]));
    return new ChatScratch(path, items.length > 0, items.map(t => new ScratchItem(t.name, t.kind, t.size, t.changedAt)), null);
  }

  public measureAsync(name: string): Promise<number> {
    return Promise.resolve(this.sizes.get(name) ?? 0);
  }

  public cleanAsync(names: readonly string[]): Promise<ChatScratchCleanResult> {
    return this.folders.cleanUnusedAsync(this.kind, names);
  }

  public questionOf(rows: readonly ScratchRow[]): ConfirmRequest {
    const names = new Set(rows.map(t => t.name));
    const files = [...this.files].reduce((sum, [name, count]) => names.has(name) ? sum + count : sum, 0);
    return new ConfirmRequest(Resources.formatUnusedMoveTitle(files), Resources.formatUnusedMoveText(files, Resources.formatFileSize(ScratchRow.sizeOf(rows))),
      Resources.scratchMoveConfirmLabel);
  }
}
