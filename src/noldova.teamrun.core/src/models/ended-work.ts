/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type BackgroundTask, DetailKind, type Message, type MessageDetail, SubAgent } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class EndedWork {
  public readonly name: string;
  public readonly isSubAgent: boolean;
  public readonly ending: string;
  public readonly text: string;
  public readonly quote: string | null;

  private constructor(name: string, isSubAgent: boolean, ending: string, text: string, quote: string | null) {
    this.name = name;
    this.isSubAgent = isSubAgent;
    this.ending = ending;
    this.text = text;
    this.quote = quote;
  }

  public static unread(name: string, taskId: string, isSubAgent: boolean, ending: string, edits: ReadonlyMap<string, string>): EndedWork {
    return new EndedWork(name, isSubAgent, ending, Resources.formatStoppedTaskWake(name, taskId, edits, ending), null);
  }

  public static command(name: string, taskId: string, task: BackgroundTask, edits: ReadonlyMap<string, string>): EndedWork {
    const ending = Resources.formatTaskEnding(task);
    const quote = Resources.formatCommandQuote(Resources.lastLinesOf(task.output ?? String.empty));
    return new EndedWork(name, false, ending, Resources.formatEndedCommandWake(name, taskId, ending, quote, edits), quote);
  }

  public static subAgent(name: string, taskId: string, task: BackgroundTask, owner: Message | null, edits: ReadonlyMap<string, string>): EndedWork {
    const row = owner?.details.findLast(t => EndedWork.isRowOf(t, task)) ?? null;
    const said = Object.isNull(row) ? null : owner?.details.findLast(t => t.parentSequence === row.sequence && t.kind === DetailKind.Note
      && Object.isNull(t.payload) && !String.isNullOrWhitespace(t.text))?.text ?? SubAgent.fromJson(row.payload).summary;
    const ending = Resources.formatSubAgentEnding(task.status);
    return new EndedWork(name, true, ending, Resources.formatEndedSubAgentWake(name, taskId, ending, said, edits),
      Object.isNull(said) ? null : Resources.formatWakeQuote(said));
  }

  private static isRowOf(detail: MessageDetail, task: BackgroundTask): boolean {
    return detail.kind === DetailKind.SubAgent && SubAgent.fromJson(detail.payload).toolUseId === task.subAgentId;
  }
}
