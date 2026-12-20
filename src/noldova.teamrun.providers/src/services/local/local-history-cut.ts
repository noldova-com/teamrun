/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Resources as CoreResources } from "@noldova/teamrun.core";

import { LocalChatMessage } from "../../models/local-chat-message.js";
import { LocalResources } from "./local-resources.js";
import { LocalSession } from "./local-session.js";

export class LocalHistoryCut {
  public readonly dropped: readonly LocalChatMessage[];
  private readonly instructions: string;
  private readonly current: readonly LocalChatMessage[];
  private readonly steps: readonly LocalChatMessage[];
  private readonly kept: readonly LocalChatMessage[];
  private readonly transcriptLength: number;
  private readonly summaryLength: number;

  public constructor(history: readonly LocalChatMessage[], turnId: string, keptTokens: number, newestTokens: number, transcriptTokens: number,
    summaryTokens: number) {
    const at = history.findIndex(t => t.turnId === turnId);
    const steps = history.slice(at + 1);
    const start = LocalHistoryCut.startOf(steps, keptTokens, newestTokens);
    this.instructions = history.filter(t => t.role === LocalResources.systemRole).map(t => t.plainText).join(String.empty);
    this.current = history.slice(at, at + 1);
    this.steps = steps.slice(0, start);
    this.kept = steps.slice(start);
    this.dropped = [...history.slice(0, at).filter(t => t.role !== LocalResources.systemRole), ...this.steps];
    this.transcriptLength = transcriptTokens * LocalResources.charactersPerToken;
    this.summaryLength = summaryTokens * LocalResources.charactersPerToken;
  }

  public get transcript(): string {
    const part = Math.floor(this.transcriptLength / LocalResources.transcriptParts);
    const summaryAt = this.instructions.indexOf(CoreResources.localSummaryHeading);
    const before = summaryAt < 0 ? [] : [LocalResources.shorten(this.instructions.slice(summaryAt), part)];
    const current = this.current.map(t => LocalResources.shorten(LocalResources.formatCurrentMessage(t.plainText), part));
    let left = this.transcriptLength - [...before, ...current].reduce((total, text) => total + text.length, 0);
    const told: string[] = [];
    for (const message of this.dropped.toReversed()) {
      const text = LocalResources.shorten(LocalHistoryCut.textOf(message), part);
      left -= text.length;
      if (left < 0)
        break;
      told.unshift(text);
    }
    const steps = Math.min(told.length, this.steps.length);
    const omitted = told.length < this.dropped.length ? [LocalResources.transcriptOmitted] : [];
    return [...before, ...omitted, ...told.slice(0, told.length - steps), ...current, ...told.slice(told.length - steps)].join(CoreResources.transcriptSeparator);
  }

  public shortened(summary: string, edits: ReadonlyMap<string, string>, heading: string): readonly LocalChatMessage[] {
    const text = CoreResources.formatOwnCompactionSummary(LocalResources.shorten(summary, this.summaryLength), edits);
    return [LocalChatMessage.system(LocalSession.withSummary(this.instructions, text, heading)), ...this.current, ...this.kept];
  }

  private static startOf(steps: readonly LocalChatMessage[], keptTokens: number, newestTokens: number): number {
    let start = steps.length;
    let tokens = 0;
    for (const [offset, message] of steps.toReversed().entries()) {
      tokens += message.estimatedTokens;
      if (tokens > (start === steps.length ? newestTokens : keptTokens))
        break;
      if (message.role === LocalResources.assistantRole)
        start = steps.length - 1 - offset;
    }
    return start;
  }

  private static textOf(message: LocalChatMessage): string {
    const calls = message.toolCalls.map(t => LocalResources.formatCall(t.name, t.arguments));
    return LocalResources.formatTranscriptPart(message.role, [message.plainText, ...calls].filter(t => t.length > 0).join("\n"));
  }
}
