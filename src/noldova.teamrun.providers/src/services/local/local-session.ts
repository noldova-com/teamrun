/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";

import { ForkUnavailableException } from "../../exceptions/fork-unavailable.exception.js";
import { LocalChatMessage } from "../../models/local-chat-message.js";
import { LocalSavedSession } from "../../models/local-saved-session.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";

export class LocalSession {
  public static open(file: string): LocalSavedSession {
    if (!existsSync(file))
      return new LocalSavedSession([], LocalResources.formatSessionUnknown(file));
    const text = readFileSync(file, "utf8");
    try {
      const parsed = JsonReader.parseValue(text);
      if (!Array.isArray(parsed) || parsed.length === 0)
        return new LocalSavedSession([], LocalResources.formatSessionDamaged(file, LocalResources.sessionWithoutMessages));
      const history = LocalSession.finishCalls(parsed.map(t => LocalChatMessage.fromJson(t)));
      return new LocalSavedSession(LocalSession.markContext(history, t => t.withKnownContext()), null);
    }
    catch (error) {
      return new LocalSavedSession([], LocalResources.formatSessionDamaged(file, FailureDescriber.describe(error)));
    }
  }

  public static load(file: string): readonly LocalChatMessage[] {
    return LocalSession.open(file).history;
  }

  public static save(file: string, history: readonly LocalChatMessage[]): void {
    writeFileSync(file, JSON.stringify(LocalSession.markContext(history, t => t.withContext(String.empty)).map(t => t.toStoredJson())));
  }

  public static fork(from: string, to: string, lastTurnId: string): void {
    const history = LocalSession.load(from);
    const start = history.findIndex(t => t.turnId === lastTurnId);
    if (start < 0)
      throw new ForkUnavailableException(LocalResources.formatTurnNotFound(lastTurnId));
    const next = history.findIndex((t, index) => index > start && !Object.isNull(t.turnId));
    LocalSession.save(to, next < 0 ? history : history.slice(0, next));
  }

  public static compact(file: string, summary: string, keptTokens: number, heading: string): void {
    const saved = LocalSession.open(file);
    if (!Object.isNull(saved.lostReason))
      throw new Error(saved.lostReason);
    const history = saved.history;
    const [first] = history;
    const system = !Object.isUndefined(first) && first.role === LocalResources.systemRole ? first : null;
    const turns = history.slice(Object.isNull(system) ? 0 : 1);
    let start = turns.length;
    let tokens = 0;
    for (const [offset, message] of turns.toReversed().entries()) {
      const index = turns.length - 1 - offset;
      tokens += message.estimatedTokens;
      if (tokens > keptTokens)
        break;
      if (LocalSession.startsTurn(message, turns[index - 1]))
        start = index;
    }
    LocalSession.save(file, [LocalSession.withSummary(system, summary, heading, turns.slice(0, start)), ...turns.slice(start)]);
  }

  public static withInstructions(history: readonly LocalChatMessage[], instructions: string): readonly LocalChatMessage[] {
    const [first] = history;
    if (Object.isUndefined(first) || first.role !== LocalResources.systemRole)
      return instructions.length === 0 ? history : [LocalChatMessage.system(instructions), ...history];
    const summary = LocalSession.summaryOf(first);
    if (first.plainText.slice(0, first.plainText.length - summary.length).trimEnd() === instructions)
      return history;
    const text = [instructions, summary].filter(t => t.length > 0).join("\n\n");
    const start = summary.length === 0 ? null : text.length - summary.length;
    return [...text.length === 0 ? [] : [LocalChatMessage.system(text, start, first.files)], ...history.slice(1)];
  }

  public static withContext(history: readonly LocalChatMessage[], context: string, turnId: string): readonly LocalChatMessage[] {
    const held = history.findIndex(t => !Object.isNull(t.contextEnd));
    const index = held < 0 ? history.findIndex(t => t.turnId === turnId) : held;
    return history.map((message, at) => at === index ? message.withContext(context) : message);
  }

  public static withSummary(system: LocalChatMessage | null, summary: string, heading: string, dropped: readonly LocalChatMessage[]): LocalChatMessage {
    const base = Object.isNull(system) ? String.empty : system.plainText.slice(0, LocalSession.summaryStartOf(system)).trimEnd();
    const kept = base.length === 0 ? base : `${base}\n\n`;
    const files = [...Object.isNull(system) ? [] : [system], ...dropped].flatMap(t => t.files);
    return LocalChatMessage.system(`${kept}${heading}\n\n${summary}`, kept.length, [...new Set(files)]);
  }

  public static summaryOf(system: LocalChatMessage | null): string {
    return Object.isNull(system) ? String.empty : system.plainText.slice(LocalSession.summaryStartOf(system));
  }

  private static markContext(history: readonly LocalChatMessage[], mark: (message: LocalChatMessage) => LocalChatMessage): LocalChatMessage[] {
    if (history.some(t => !Object.isNull(t.contextEnd)))
      return [...history];
    const first = history.findIndex(t => t.role === LocalResources.userRole);
    return history.map((message, at) => at === first ? mark(message) : message);
  }

  private static finishCalls(history: readonly LocalChatMessage[]): LocalChatMessage[] {
    const finished: LocalChatMessage[] = [];
    let open: readonly LocalToolCall[] = [];
    for (const message of history) {
      if (message.role === LocalResources.toolRole)
        open = open.slice(1);
      else {
        finished.push(...LocalSession.endedOf(open));
        open = message.toolCalls;
      }
      finished.push(message);
    }
    return [...finished, ...LocalSession.endedOf(open)];
  }

  private static endedOf(calls: readonly LocalToolCall[]): readonly LocalChatMessage[] {
    return calls.map(t => LocalChatMessage.tool(t.id, LocalResources.callUnfinished));
  }

  private static summaryStartOf(system: LocalChatMessage): number {
    if (!Object.isNull(system.summaryStart))
      return system.summaryStart;
    const at = system.plainText.indexOf(CoreResources.localSummaryHeading);
    return at < 0 ? system.plainText.length : at;
  }

  private static startsTurn(message: LocalChatMessage, before: LocalChatMessage | undefined): boolean {
    return message.role === LocalResources.userRole && (!Object.isNull(message.turnId) || Object.isUndefined(before)
      || before.role !== LocalResources.toolRole);
  }
}
