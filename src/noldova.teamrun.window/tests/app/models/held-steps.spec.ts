/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { ContentClip, DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { HeldSteps } from "../../../src/app/models/held-steps";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { Resources } from "../../../src/resources";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("HeldSteps", () => {
  const output = "o".repeat(5_000);
  const none = (): ReadonlySet<number> => new Set();
  const command = (sequence: number, payload: JsonValue = { status: "completed", exitCode: 0, shellCommand: "run", shellOutput: output }, parent: number | null = null): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `$ run ${sequence}\n${output}`, payload, SampleData.timestamp, parent);
  const reply = (id: string, sequence: number, details: readonly MessageDetail[], chatId: string = "c1", status: MessageStatus = MessageStatus.Completed): Message =>
    new Message(id, chatId, sequence, MessageAuthor.Provider, null, status, details, SampleData.provenance, SampleData.timestamp, SampleData.timestamp,
      status === MessageStatus.Running ? null : SampleData.timestamp);
  const cut = (messages: readonly Message[]): readonly string[] => messages.map(t => t.id);
  let steps: HeldSteps;

  beforeEach(() => {
    steps = new HeldSteps(new FormatterService(), 11_000);
  });

  it("counts a text's bytes as the engine holds them: one for each character, or two once one of them is wide", () => {
    const plain = reply("r1", 0, [new MessageDetail(0, DetailKind.Command, "abcd\u00e9", { output: "xyz", exitCode: 0, list: ["ab", null] }, SampleData.timestamp)]);
    const wide = reply("r2", 1, [new MessageDetail(0, DetailKind.Command, "\u2026abcd", "\u2713", SampleData.timestamp)]);

    expect([steps.bytesOf(plain), steps.bytesOf(plain), steps.bytesOf(wide)]).toEqual([10, 10, 12]);
  });

  it("counts an output that shares its step's text once", () => {
    const text = `$ run\n${output}`;
    const shared = MessageDetail.fromJson(new MessageDetail(0, DetailKind.Command, text, { shellOutput: output }, SampleData.timestamp).toJson());

    expect(steps.bytesOf(reply("r1", 0, [shared]))).toBe(text.length);
  });

  it("leaves everything whole under the limit, and above it cuts the oldest first, the chats in their order", () => {
    const messages = [0, 1, 2].map(t => reply(`r${t}`, t, [command(0)]));
    const other = [reply("o0", 0, [command(0)], "c2")];

    expect(steps.overLimit([messages.slice(0, 1)], none)).toEqual([]);
    expect(cut(steps.overLimit([messages, other], none))).toEqual(["r1", "r0", "o0"]);
    expect(cut(steps.overLimit([other, messages], none))).toEqual(["r2", "r1", "r0"]);
  });

  it("keeps a cut step's first line, a short start and the paths its whole text is read from", () => {
    const whole = reply("r1", 0, [SampleData.detail(0, DetailKind.Text, "t".repeat(20_000)), command(1), SampleData.detail(2, DetailKind.Command, "$ short")]);
    const short = Required.of(steps.overLimit([[whole]], none)[0]);
    const step = Required.of(short.details[1]);

    expect([short.details[0], short.details[2]]).toEqual([whole.details[0], whole.details[2]]);
    expect(step.text).toBe(`$ run 1\n${output}`.slice(0, 7 + Resources.droppedStepStart));
    expect(step.payload).toEqual({ status: "completed", exitCode: 0, shellCommand: "run", shellOutput: output.slice(0, Resources.droppedStepStart) });
    expect(step.clips.map(t => [t.path, t.length])).toEqual([[ContentClip.pathOf(["text"]), whole.details[1]?.text.length], [ContentClip.pathOf(["payload", "shellOutput"]), output.length]]);
    expect([steps.hasDropped(whole), steps.hasDropped(short)]).toEqual([false, true]);
    expect(steps.overLimit([[short]], none)).toEqual([]);
  });

  it("never cuts a reply on screen or still running, nor a step the reader opened", () => {
    const shown = reply("shown", 0, [command(0)]);
    const running = reply("running", 1, [command(0)], "c1", MessageStatus.Running);
    const opened = reply("opened", 2, [command(0), command(1)]);
    const holder = {};
    steps.show(holder, [shown]);

    const short = steps.overLimit([[shown, running, opened]], t => new Set(t === opened ? [1] : []));
    expect(cut(short)).toEqual(["opened"]);
    expect([short[0]?.details[0]?.isPartial, short[0]?.details[1]]).toEqual([true, opened.details[1]]);
    steps.hide(holder);
    expect(cut(steps.overLimit([[shown, running]], none))).toEqual(["shown"]);
  });

  it("keeps failed steps and those whose card reads the whole text, and cuts a sub-agent's commands and a call's answer", () => {
    const agent = new SubAgent("t1", "Explore", "Look", "Haiku 5.5", SubAgentStatus.Completed, false, 1, 10, 1_000, "Found.");
    const details = [
      command(0, { status: "completed", exitCode: 1, shellOutput: output }),
      command(1, { status: "completed", servedTool: "teamrun_send_message", servedInput: { text: "hi" } }),
      new MessageDetail(2, DetailKind.SubAgent, "Look", agent.toJson(), SampleData.timestamp),
      command(3, { status: "completed", exitCode: 0, shellOutput: output }, 2),
      new MessageDetail(4, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "u1" }, SampleData.timestamp),
      new MessageDetail(5, DetailKind.Command, `files\n${output}`, { toolUseId: "u1" }, SampleData.timestamp),
      new MessageDetail(6, DetailKind.Command, "> cat", { tool: "Bash", toolUseId: "u2" }, SampleData.timestamp),
      new MessageDetail(7, DetailKind.Command, `failed\n${output}`, { toolUseId: "u2", isError: true }, SampleData.timestamp)
    ];

    expect(steps.overLimit([[reply("r1", 0, details)]], none)[0]?.details.flatMap(t => t.isPartial ? [t.sequence] : [])).toEqual([3, 5]);
  });

  it("leaves a step whole whose text is one line and whose payload holds no output", () => {
    const line = `$ ${output}`;
    const details = [null, [output], { status: "completed", exitCode: 0, shellCommand: output, shellOutput: "ok" }]
      .map((payload, index) => new MessageDetail(index, DetailKind.Command, line, payload, SampleData.timestamp));

    expect(steps.overLimit([[reply("r1", 0, details)]], none)).toEqual([]);
  });

  it("puts back the whole steps that were read, and asks no more for one the read doesn't hold", () => {
    const whole = reply("r1", 0, [command(0), command(1)]);
    const short = Required.of(steps.overLimit([[whole]], none)[0]);

    const restored = steps.restored(short, whole.withDetails(whole.details.slice(0, 1)));
    expect(restored.details).toEqual([whole.details[0], short.details[1]]);
    expect([restored.details[1]?.isPartial, steps.hasDropped(restored)]).toEqual([true, false]);
  });
});
