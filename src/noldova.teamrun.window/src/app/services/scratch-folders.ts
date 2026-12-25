/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";
import type { JsonValue } from "@noldova/context.json";
import { ChatIdParams, ChatScratch, ChatScratchCleanParams, ChatScratchCleanResult, ChatScratchMeasureParams, ChatScratchSize, MethodName, ScratchRules, ScratchRulesResult,
  ScratchRulesRunParams, UnusedCheckpoints, UnusedCheckpointsDeleteParams, UnusedCheckpointsDeleteResult, UnusedCheckpointsFinishParams,
  UnusedCheckpointsFinishResult, UnusedFiles, UnusedFilesCleanParams, type UnusedFilesKind, UnusedFilesParams } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ListNotArrayException } from "../exceptions/list-not-array.exception";

export class ScratchFolders {
  private readonly context: IWindowPartContext;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async listAsync(signal: AbortSignal): Promise<readonly ChatScratchSize[]> {
    return ScratchFolders.sizesOf(await this.request(MethodName.ChatScratchList, null, signal));
  }

  public async readAsync(chatId: string, signal: AbortSignal): Promise<ChatScratch> {
    return ChatScratch.fromJson(await this.request(MethodName.ChatScratchRead, new ChatIdParams(chatId).toJson(), signal));
  }

  public async measureAsync(chatId: string, name: string | null, signal: AbortSignal): Promise<number> {
    return Number(await this.request(MethodName.ChatScratchMeasure, new ChatScratchMeasureParams(chatId, name).toJson(), signal));
  }

  public async cleanAsync(chatId: string, names: readonly string[]): Promise<ChatScratchCleanResult> {
    return ChatScratchCleanResult.fromJson(await this.request(MethodName.ChatScratchClean, new ChatScratchCleanParams(chatId, names).toJson()));
  }

  public async readRulesAsync(signal: AbortSignal): Promise<ScratchRules> {
    return ScratchRules.fromJson(await this.request(MethodName.ScratchRulesRead, null, signal));
  }

  public async saveRulesAsync(rules: ScratchRules): Promise<ScratchRules> {
    return ScratchRules.fromJson(await this.request(MethodName.ScratchRulesSave, rules.toJson()));
  }

  public async planRulesAsync(signal: AbortSignal): Promise<readonly ChatScratchSize[]> {
    return ScratchFolders.sizesOf(await this.request(MethodName.ScratchRulesPlan, null, signal));
  }

  public async runRulesAsync(chats: readonly ChatScratchSize[]): Promise<ScratchRulesResult> {
    return ScratchRulesResult.fromJson(await this.request(MethodName.ScratchRulesRun, new ScratchRulesRunParams(chats).toJson()));
  }

  public async readUnusedAsync(kind: UnusedFilesKind, signal: AbortSignal): Promise<UnusedFiles> {
    return UnusedFiles.fromJson(await this.request(MethodName.UnusedFilesRead, new UnusedFilesParams(kind).toJson(), signal));
  }

  public async cleanUnusedAsync(kind: UnusedFilesKind, names: readonly string[]): Promise<ChatScratchCleanResult> {
    return ChatScratchCleanResult.fromJson(await this.request(MethodName.UnusedFilesClean, new UnusedFilesCleanParams(kind, names).toJson()));
  }

  public async listUnusedCheckpointsAsync(signal: AbortSignal): Promise<readonly UnusedCheckpoints[]> {
    return ScratchFolders.listOf(await this.request(MethodName.UnusedCheckpointsList, null, signal)).map(t => UnusedCheckpoints.fromJson(t));
  }

  public async finishUnusedCheckpointsAsync(id: string): Promise<UnusedCheckpointsFinishResult> {
    return UnusedCheckpointsFinishResult.fromJson(await this.request(MethodName.UnusedCheckpointsFinish, new UnusedCheckpointsFinishParams(id).toJson()));
  }

  public async deleteUnusedCheckpointsAsync(id: string, givesUpRestore: boolean): Promise<UnusedCheckpointsDeleteResult> {
    const params = new UnusedCheckpointsDeleteParams(id, givesUpRestore);
    return UnusedCheckpointsDeleteResult.fromJson(await this.request(MethodName.UnusedCheckpointsDelete, params.toJson()));
  }

  private static sizesOf(listed: JsonValue): readonly ChatScratchSize[] {
    return ScratchFolders.listOf(listed).map(t => ChatScratchSize.fromJson(t));
  }

  private static listOf(listed: JsonValue): readonly JsonValue[] {
    if (!Array.isArray(listed))
      throw new ListNotArrayException(Resources.formatValueKind(listed));
    return listed;
  }

  private request(method: MethodName, parameters: JsonValue, signal?: AbortSignal): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters, signal);
  }
}
