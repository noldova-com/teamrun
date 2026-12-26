/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { DetailKind, Harness, MessageDetail, Teammate } from "@noldova/teamrun.protocol";

import { ActivityEntry } from "../../../src/app/models/activity-entry";
import { RunWords } from "../../../src/app/models/run-words";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("RunWords", () => {
  const message = SendSteps.reply([]);
  const step = (sequence: number, result: MessageDetail | null = null): ActivityEntry =>
    new ActivityEntry(new MessageDetail(sequence, DetailKind.Command, "> npm test", null, SampleData.timestamp), result);
  let formatter: FormatterService;
  let words: RunWords;

  beforeEach(() => {
    formatter = TestBed.inject(FormatterService);
    words = new RunWords(formatter);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("puts a run's words together once while its steps stay the same, also when they come in a new list", () => {
    const summary = vi.spyOn(formatter, "activitySummary");
    const [first, second] = [step(1), step(2)];
    const entries = [first, second];

    expect([words.of(message, 1, entries, []), words.of(message, 1, entries, []),
      words.of(message, 1, [new ActivityEntry(first.detail, null), new ActivityEntry(second.detail, null)], [])]).toEqual(Array.from({ length: 3 }, () => "Ran 2 commands"));
    expect(summary).toHaveBeenCalledTimes(1);
  });

  it("puts them together again once a step comes, a step is replaced or its result comes, and keeps each run's own", () => {
    const summary = vi.spyOn(formatter, "activitySummary");
    const first = step(1);
    const shown = [[first], [first, step(2)], [first, step(3)], [first, step(3, SampleData.detail(4, DetailKind.Note, "ok"))]].map(t => words.of(message, 1, t, []));
    const other = words.of(message, 9, [step(9)], []);

    expect([...shown, other]).toEqual(["Ran 1 command", "Ran 2 commands", "Ran 2 commands", "Ran 2 commands", "Ran 1 command"]);
    expect(summary).toHaveBeenCalledTimes(5);
  });

  it("names whom a run's messages went to as the teammates are named now", () => {
    const call = SendSteps.call(3, "teamrun_message_report", { teammate_id: "bob", text: "Check this." });
    const answer = SendSteps.answer(4, 3, JSON.stringify({ chatId: "c-org", sent: SendSteps.result("c-org", [], []).toJson() }));
    const [first, reply] = [step(1), SendSteps.reply([step(1).detail, call, answer])];
    const named = (name: string): string => words.of(reply, 1, [first, new ActivityEntry(call, answer)],
      [new Teammate("bob", name, null, "a1", Harness.Provider, null, null, "t", "t")]);

    expect(["Bob", "Robert"].map(t => named(t).includes(t))).toEqual([true, true]);
  });

  it("keeps the words of a run with a sent message until the reply, its steps or the teammates change", () => {
    const summary = vi.spyOn(formatter, "activitySummary");
    const [call, answer] = [SendSteps.call(2, "teamrun_send_message", { chat_id: "c2", text: "Check this." }), SendSteps.answer(3, 2,
      JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))];
    const [reply, later] = [SendSteps.reply([call, answer]), SendSteps.reply([call, answer])];
    const entries = [new ActivityEntry(call, answer)];
    const [none, others]: readonly [readonly Teammate[], readonly Teammate[]] = [[], []];

    const shown = [[reply, none], [reply, none], [later, none], [later, others], [later, others]] as const;
    const texts = shown.map(([t, teammates]) => words.of(t, 2, entries, teammates));

    expect(new Set(texts).size).toBe(1);
    expect(texts[0]).toContain("Bob");
    expect(summary).toHaveBeenCalledTimes(3);
  });
});
