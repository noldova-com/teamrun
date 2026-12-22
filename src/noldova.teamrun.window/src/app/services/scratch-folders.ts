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
  ScratchRulesRunParams } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class ScratchFolders {
  private readonly context: IWindowPartContext;

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public async listAsync(signal: AbortSignal): Promise<readonly ChatScratchSize[]> {
    const listed = await this.request(MethodName.ChatScratchList, null, signal);
    return Array.isArray(listed) ? listed.map(t => ChatScratchSize.fromJson(t)) : [];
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
    const planned = await this.request(MethodName.ScratchRulesPlan, null, signal);
    return Array.isArray(planned) ? planned.map(t => ChatScratchSize.fromJson(t)) : [];
  }

  public async runRulesAsync(chatIds: readonly string[]): Promise<ScratchRulesResult> {
    return ScratchRulesResult.fromJson(await this.request(MethodName.ScratchRulesRun, new ScratchRulesRunParams(chatIds).toJson()));
  }

  private request(method: MethodName, parameters: JsonValue, signal?: AbortSignal): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters, signal);
  }
}
