/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, Harness, MessageDetail, MessageStatus, Teammate } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";
import { SendSteps } from "./send-steps.fixture";
import { StepRoster } from "../../src/app/models/step-roster";
import { FormatterService } from "../../src/app/services/formatter.service";

export class ToolStepTitles {
  public static readonly team: readonly Teammate[] = [ToolStepTitles.teammate("bob", "Bob"), ToolStepTitles.teammate("ana", "Ana"),
    ToolStepTitles.teammate("max", "Max"), ToolStepTitles.teammate("eva", "Eva"), ToolStepTitles.teammate("dan", "Dan"),
    ToolStepTitles.teammate("reviewer", "Code Reviewer"), ToolStepTitles.teammate("writer", "Code Writer"), ToolStepTitles.teammate("own", "Own")];
  public static readonly failure: MessageDetail = ToolStepTitles.note(1, "It failed.", { toolUseId: "tu-0", isError: true });
  public static readonly denial: MessageDetail = ToolStepTitles.note(1, "Denied by the TeamRun user.", { toolUseId: "tu-0", isError: true, denied: true });

  private readonly formatter: FormatterService = new FormatterService();

  public static teammate(id: string, name: string): Teammate {
    return new Teammate(id, name, null, "a1", Harness.Provider, null, null, "t", "t");
  }

  public static note(sequence: number, text: string, payload: JsonObject): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Note, text, payload, SampleData.timestamp);
  }

  public static terminal(tool: string, title: string, payload: JsonObject): MessageDetail {
    return new MessageDetail(0, DetailKind.Command, "npm test", { ...payload, tool, command: "npm test", terminalId: "t1", terminalTitle: "Tools",
      exitCode: 0, status: "completed", title }, SampleData.timestamp);
  }

  public shown(details: readonly MessageDetail[], status: MessageStatus,
    teammates: readonly Teammate[] = ToolStepTitles.team): readonly (string | undefined)[] {
    const reply = SampleData.withStatus(SampleData.reply, status, details);
    const entries = this.formatter.activity(reply);
    const roster = new StepRoster(teammates, "own");
    const listed = this.formatter.callsOf(reply, entries, null, false, false, null, undefined, [], null, roster).at(0)?.title;
    const step = this.formatter.latestStepOf(reply, entries, null, false, roster);
    return Object.isNull(step) ? [listed] : [listed, step.title, step.fullTitle];
  }

  public named(payload: JsonObject): string | undefined {
    return this.shown([ToolStepTitles.note(0, "Call", { title: "Used it", ...payload })], MessageStatus.Completed)[0];
  }

  public sent(text: string, result: string, teammates: readonly Teammate[]): string | undefined {
    const call = SendSteps.call(0, "teamrun_send_message", { chat_id: "c1", text });
    const later = SampleData.detail(2, DetailKind.Error, "It stopped.");
    return this.shown([call, SendSteps.answer(1, 0, result), later], MessageStatus.Completed, teammates)[0];
  }

  public statesOf(call: MessageDetail): readonly (string | undefined)[] {
    return [
      ...new Set(this.shown([call], MessageStatus.Running)),
      ...new Set(this.shown([call, SendSteps.answer(1, 0, "[]")], MessageStatus.Completed)),
      ...new Set(this.shown([call, ToolStepTitles.failure], MessageStatus.Completed)),
      ...new Set(this.shown([call, ToolStepTitles.denial], MessageStatus.Completed))
    ];
  }
}
