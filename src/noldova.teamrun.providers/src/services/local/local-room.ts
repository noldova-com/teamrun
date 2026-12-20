/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SessionCompaction } from "@noldova/teamrun.core";

import type { LocalChatMessage } from "../../models/local-chat-message.js";
import type { LocalChatTool } from "../../models/local-chat-tool.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalHistoryCut } from "./local-history-cut.js";
import { LocalResources } from "./local-resources.js";

export class LocalRoom {
  private window: number | null;
  private toolTokens: number = 0;
  private scale: number = 1;
  private counted: number = 0;
  private countedMessages: number = 0;

  public constructor(window: number | null) {
    this.window = window;
  }

  public static isRefusal(error: unknown): boolean {
    return LocalResources.contextRefusalPattern.test(FailureDescriber.describe(error));
  }

  public offer(tools: readonly LocalChatTool[]): void {
    this.toolTokens = Math.ceil(JSON.stringify(tools.map(t => t.toJson())).length / LocalResources.charactersPerToken);
  }

  public count(history: readonly LocalChatMessage[], promptTokens: number | null): void {
    if (Object.isNull(promptTokens))
      return;
    this.scale = Math.max(1, promptTokens / (this.toolTokens + LocalRoom.tokensOf(history)));
    this.counted = promptTokens;
    this.countedMessages = history.length;
  }

  public refuse(history: readonly LocalChatMessage[]): void {
    const estimated = this.toolTokens + LocalRoom.tokensOf(history);
    if (Object.isNull(this.window))
      this.window = Math.floor(estimated * this.scale * LocalResources.refusedWindowShare);
    else
      this.scale = Math.max(this.scale, this.window / (estimated * LocalResources.refusedWindowShare));
  }

  public isFull(history: readonly LocalChatMessage[]): boolean {
    return !Object.isNull(this.window) && this.usedOf(history) >= SessionCompaction.limitOf(this.window);
  }

  public cutOf(history: readonly LocalChatMessage[], turnId: string): LocalHistoryCut {
    const window = this.window ?? this.usedOf(history);
    const free = this.freeOf(history, turnId, window);
    return new LocalHistoryCut(history, turnId, Math.min(SessionCompaction.keptOf(window), Math.floor(free / LocalResources.keptShare)),
      Math.floor(free / LocalResources.keptShare), Math.floor(window / LocalResources.transcriptShare / this.scale),
      Math.max(LocalResources.leastSummary, Math.floor(free / LocalResources.resultShare)));
  }

  public restart(): void {
    this.counted = 0;
    this.countedMessages = 0;
  }

  public fit(output: string, history: readonly LocalChatMessage[], turnId: string): string {
    return Object.isNull(this.window) ? output : LocalResources.shorten(output, this.charactersFor(history, turnId));
  }

  public charactersFor(history: readonly LocalChatMessage[], turnId: string): number {
    if (Object.isNull(this.window))
      return LocalResources.unknownWindowCharacters;
    const share = Math.min(this.window / LocalResources.windowShare, this.freeOf(history, turnId, this.window) / LocalResources.resultShare);
    return Math.floor(Math.max(LocalResources.leastSummary, share)) * LocalResources.charactersPerToken;
  }

  private freeOf(history: readonly LocalChatMessage[], turnId: string, window: number): number {
    const fixed = history.filter(t => t.role === LocalResources.systemRole || t.turnId === turnId);
    return SessionCompaction.limitOf(window) / this.scale - this.toolTokens - LocalRoom.tokensOf(fixed);
  }

  private usedOf(history: readonly LocalChatMessage[]): number {
    const added = LocalRoom.tokensOf(history.slice(this.countedMessages)) + (this.countedMessages === 0 ? this.toolTokens : 0);
    return this.counted + Math.ceil(added * this.scale);
  }

  private static tokensOf(messages: readonly LocalChatMessage[]): number {
    return messages.reduce((total, message) => total + message.estimatedTokens, 0);
  }
}
