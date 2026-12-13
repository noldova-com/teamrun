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
import { InstructionKey } from "@noldova/teamrun.protocol";

import { ForkUnavailableException } from "../../exceptions/fork-unavailable.exception.js";
import { LocalChatMessage } from "../../models/local-chat-message.js";
import { LocalResources } from "./local-resources.js";

export class LocalSession {
  public static load(file: string): LocalChatMessage[] {
    if (!existsSync(file))
      return [];
    const parsed = JsonReader.parseValue(readFileSync(file, "utf8"));
    return Array.isArray(parsed) ? parsed.map(t => LocalChatMessage.fromJson(t)) : [];
  }

  public static save(file: string, history: readonly LocalChatMessage[]): void {
    writeFileSync(file, JSON.stringify(history.map(t => t.toStoredJson())));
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
    if (!existsSync(file))
      throw new Error(LocalResources.formatSessionUnknown(file));
    const history = LocalSession.load(file);
    const [first] = history;
    const system = !Object.isUndefined(first) && first.role === LocalResources.systemRole ? first : null;
    const turns = history.slice(Object.isNull(system) ? 0 : 1);
    let start = turns.length;
    let tokens = 0;
    for (const [offset, message] of turns.toReversed().entries()) {
      const index = turns.length - 1 - offset;
      tokens += LocalSession.tokensOf(message);
      if (tokens > keptTokens)
        break;
      if (LocalSession.startsTurn(message, turns[index - 1]))
        start = index;
    }
    LocalSession.save(file, [LocalChatMessage.system(LocalSession.withSummary(system?.text ?? String.empty, summary, heading)), ...turns.slice(start)]);
  }

  private static withSummary(instructions: string, summary: string, heading: string): string {
    const at = [heading, CoreResources.instructionDefaultOf(InstructionKey.LocalSummary)].map(t => instructions.indexOf(t)).filter(t => t >= 0);
    const base = (at.length === 0 ? instructions : instructions.slice(0, Math.min(...at))).trimEnd();
    const added = `${heading}\n\n${summary}`;
    return base.length === 0 ? added : `${base}\n\n${added}`;
  }

  private static startsTurn(message: LocalChatMessage, before: LocalChatMessage | undefined): boolean {
    return message.role === LocalResources.userRole && (Object.isUndefined(before) || before.role !== LocalResources.toolRole);
  }

  private static tokensOf(message: LocalChatMessage): number {
    return Math.ceil(JSON.stringify(message.toJson()).length / LocalResources.charactersPerToken);
  }
}
