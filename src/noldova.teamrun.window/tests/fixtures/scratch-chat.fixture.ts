/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { ChatIdParams, ChatScratch, ChatScratchCleanParams, ChatScratchCleanResult, ChatScratchMeasureParams, ChatScratchSize, type FilesNotPutBack, LinkTarget,
  LinkTargetKind, MethodName, ScratchItem,
  ScratchItemKind, ScratchRules, ScratchRulesResult, ScratchRulesRunParams, UnusedCheckpoints, UnusedCheckpointsDeleteParams,
  UnusedCheckpointsDeleteResult, UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishParams, UnusedCheckpointsFinishResult, UnusedCheckpointsOutcome,
  UnusedFiles, UnusedFilesCleanParams, UnusedFilesKind,
  UnusedFilesParams, UnusedItem } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";

export class ScratchChat {
  public static readonly megabyte: number = 1024 * 1024;
  public static readonly usedAt: string = "2026-03-05T10:00:00";
  public static readonly path: string = "/home/ada/.noldova/scratch/c1";

  private static readonly ended: ReadonlySet<UnusedCheckpointsFinishOutcome> = new Set([UnusedCheckpointsFinishOutcome.Finished,
    UnusedCheckpointsFinishOutcome.Undone, UnusedCheckpointsFinishOutcome.NotStopped]);

  public readonly refused: Set<string> = new Set();
  public readonly counted: string[] = [];
  public items: readonly ScratchItem[] = [];
  public folderSizes: ReadonlyMap<string, number> = new Map();
  public chats: ReadonlyMap<string, number> = new Map();
  public rules: ScratchRules = ScratchRules.usual;
  public planned: ReadonlyMap<string, number> = new Map();
  public kept: number = 0;
  public unused: ReadonlyMap<UnusedFilesKind, readonly UnusedItem[]> = new Map();
  public checkpoints: readonly UnusedCheckpoints[] = [];
  public deleteOutcome: UnusedCheckpointsOutcome = UnusedCheckpointsOutcome.Deleted;
  public notPutBack: readonly FilesNotPutBack[] = [];
  public leftFolders: readonly string[] = [];
  public finished: UnusedCheckpointsFinishResult = new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Finished);
  public readonly unusedReads: UnusedFilesKind[] = [];
  public readonly ran: (readonly string[])[] = [];
  public uses: ReadonlyMap<string, string> = new Map();
  public onRan: () => void = () => undefined;
  public holdAsync: (name: string) => Promise<void> = () => Promise.resolve();

  public static file(name: string, size: number, changedAt: string = "2026-03-02T09:12:00"): ScratchItem {
    return new ScratchItem(name, ScratchItemKind.File, size, changedAt);
  }

  public static folder(name: string): ScratchItem {
    return new ScratchItem(name, ScratchItemKind.Folder, null, "2026-03-01T16:40:00");
  }

  public static link(name: string, path: string = "/home/ada/work/trail-site/website", kind: LinkTargetKind = LinkTargetKind.Folder): ScratchItem {
    return new ScratchItem(name, ScratchItemKind.Link, 12, "2026-02-12T10:05:00", new LinkTarget(path, kind));
  }

  public static unusedOf(name: string, size: number, files: number = 1, changedAt: string = "2026-03-02T09:12:00"): UnusedItem {
    return new UnusedItem(name, name.includes(".") ? ScratchItemKind.File : ScratchItemKind.Folder, size, files, changedAt);
  }

  public answerOn(context: FakeWindowPartContext): this {
    context.answer(MethodName.ChatScratchRead, t => new ChatScratch(ScratchChat.pathOf(ChatIdParams.fromJson(t).chatId), true, this.items, null).toJson())
      .answer(MethodName.ChatScratchList, () => [...this.chats.keys()].map(t => new ChatScratchSize(t, null, this.uses.get(t) ?? ScratchChat.usedAt).toJson()))
      .answer(MethodName.ChatScratchMeasure, t => this.measureAsync(ChatScratchMeasureParams.fromJson(t)))
      .answer(MethodName.ChatScratchClean, t => this.clean(ChatScratchCleanParams.fromJson(t)))
      .answer(MethodName.UnusedFilesRead, async t => {
        const { kind } = UnusedFilesParams.fromJson(t);
        this.unusedReads.push(kind);
        await this.holdAsync(kind);
        return new UnusedFiles(kind, `/home/ada/.noldova/${kind}`, this.unused.get(kind) ?? []).toJson();
      })
      .answer(MethodName.UnusedFilesClean, t => this.cleanUnused(UnusedFilesCleanParams.fromJson(t)))
      .answer(MethodName.UnusedCheckpointsList, () => this.checkpoints.map(t => t.toJson()))
      .answer(MethodName.UnusedCheckpointsDelete, async t => {
        const { id } = UnusedCheckpointsDeleteParams.fromJson(t);
        await this.holdAsync(id);
        if (this.deleteOutcome === UnusedCheckpointsOutcome.Deleted)
          this.checkpoints = this.checkpoints.filter(u => u.id !== id);
        return new UnusedCheckpointsDeleteResult(this.deleteOutcome, this.notPutBack, this.leftFolders).toJson();
      })
      .answer(MethodName.UnusedCheckpointsFinish, async t => {
        const { id } = UnusedCheckpointsFinishParams.fromJson(t);
        await this.holdAsync(id);
        if (ScratchChat.ended.has(this.finished.outcome))
          this.checkpoints = this.checkpoints.map(u => u.id === id ? new UnusedCheckpoints(id, u.path, u.size) : u);
        return this.finished.toJson();
      })
      .answer(MethodName.ScratchRulesRead, () => this.rules.toJson())
      .answer(MethodName.ScratchRulesSave, t => {
        this.rules = ScratchRules.fromJson(t);
        return this.rules.toJson();
      })
      .answer(MethodName.ScratchRulesPlan, () => [...this.planned].map(t => new ChatScratchSize(t[0], t[1], this.uses.get(t[0]) ?? ScratchChat.usedAt).toJson()))
      .answer(MethodName.ScratchRulesRun, async t => {
        const chatIds = ScratchRulesRunParams.fromJson(t).chats.map(u => u.chatId);
        await this.holdAsync(MethodName.ScratchRulesRun);
        this.ran.push(chatIds);
        this.onRan();
        return new ScratchRulesResult(chatIds.length - this.kept, this.kept, chatIds.reduce((sum, u) => sum + (this.planned.get(u) ?? 0), 0)).toJson();
      });
    return this;
  }

  private static pathOf(chatId: string): string {
    return chatId === "c1" ? ScratchChat.path : `/home/ada/.noldova/scratch/${chatId}`;
  }

  private async measureAsync(params: ChatScratchMeasureParams): Promise<JsonValue> {
    const what = params.name ?? params.chatId;
    this.counted.push(what);
    await this.holdAsync(what);
    if (!Object.isNull(params.name))
      return this.folderSizes.get(params.name) ?? 0;
    return this.chats.get(params.chatId) ?? this.items.reduce((sum, t) => sum + (t.size ?? this.folderSizes.get(t.name) ?? 0), 0);
  }

  private cleanUnused({ kind, names }: UnusedFilesCleanParams): JsonValue {
    const moved = names.filter(t => !this.refused.has(t));
    this.unused = new Map([...this.unused].map(([other, items]) => [other, other === kind ? items.filter(t => !moved.includes(t.name)) : items]));
    return new ChatScratchCleanResult(moved, names.filter(t => this.refused.has(t))).toJson();
  }

  private clean(params: ChatScratchCleanParams): JsonValue {
    const refused = params.names.filter(t => this.refused.has(t));
    const moved = params.names.filter(t => !this.refused.has(t));
    this.items = this.items.filter(t => !moved.includes(t.name));
    return new ChatScratchCleanResult(moved, refused).toJson();
  }
}
