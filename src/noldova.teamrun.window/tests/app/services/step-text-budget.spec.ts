/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import {
  ContentClip, DetailKind, FileChangeSummary, Message, MessageAuthor, MessageDetail, MessagePage, MessageStatus, Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { ConversationHistorySource } from "../../../src/app/models/conversation-history-source";
import { ClippedContentService } from "../../../src/app/services/clipped-content.service";
import { StepTextBudget } from "../../../src/app/services/step-text-budget";
import { Resources } from "../../../src/resources";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("StepTextBudget", () => {
  const output = "o".repeat(Resources.stepTextLimit / 8 - 6);
  const long = `$ run\n${output}`;
  const preview = ProtocolResources.contentShortPreviewLength;
  const answer = "a".repeat(preview * 2);
  let clock: FakeClock;
  let sources: ConversationHistorySource[];
  let opened: Set<string>;
  let budget: StepTextBudget;

  beforeEach(() => {
    clock = new FakeClock(0);
    sources = [];
    opened = new Set();
    budget = new StepTextBudget(clock, () => sources, t => opened.has(t.id), ClippedContentService.of(new FakeWindowPartContext()));
  });

  const step = (text: string = long, payload: JsonObject = { command: "run" }): MessageDetail =>
    new MessageDetail(0, DetailKind.Command, text, payload, SampleData.timestamp);
  const reply = (sequence: number, first: MessageDetail = step(), status: MessageStatus = MessageStatus.Completed, chatId: string = "c1"): Message =>
    SampleData.withStatus(new Message(`${chatId}-m${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Running, [],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null), status,
      [first, new MessageDetail(1, DetailKind.Text, answer, null, SampleData.timestamp)]);
  const chatOf = (messages: readonly Message[]): ConversationHistorySource => {
    const source = new ConversationHistorySource(new MessagePage(messages, false, false, messages.length), () => Promise.resolve([]));
    sources.push(source);
    return source;
  };
  const replies = (count: number, chatId: string = "c1"): Message[] =>
    Array.from({ length: count }, (_, index) => reply(index, step(), MessageStatus.Completed, chatId));
  const shortIn = (source: ConversationHistorySource): number[] =>
    source.held.filter(t => (t.details[0]?.text.length ?? 0) <= preview).map(t => t.sequence);
  const trim = (): void => {
    budget.schedule();
    clock.advance(Resources.stepTextDelayMilliseconds);
  };

  it("keeps every text up to the limit, and past it shortens the oldest finished steps down to the target, leaving the answers whole", () => {
    const source = chatOf(replies(8));
    trim();
    const atLimit = shortIn(source);
    source.upsert(reply(8));
    source.upsert(reply(9));
    const revision = source.revision();

    trim();
    const shortened = source.heldAt(0);

    expect([atLimit, shortIn(source), source.revision() - revision]).toEqual([[], [0, 1, 2, 3], 1]);
    expect(shortened?.details[0]?.clips).toEqual([new ContentClip(ContentClip.pathOf(["text"]), long.length)]);
    expect(source.held.every(t => t.details[1]?.text === answer)).toBe(true);
  });

  it("shortens the chats no tab draws first, and then the rows farthest from those drawn, whichever tab draws them", () => {
    const shown = chatOf(replies(7));
    const away = chatOf(replies(3, "c2"));
    shown.keepAround(() => [1]);
    shown.keepAround(() => [2]);

    trim();

    expect([shortIn(away), shortIn(shown)]).toEqual([[0, 1, 2], [6]]);
  });

  it("never shortens a row on the screen, an opened one or a running reply, and none of a chat with a selection", () => {
    const shown = chatOf([...replies(5), reply(5, step(), MessageStatus.Running)]);
    shown.keepAround(() => [0, 1]);
    opened.add("c1-m2");
    const selected = chatOf(replies(6, "c2"));
    let isSelected = true;
    selected.keepAround(() => [4], () => isSelected);

    trim();
    const during = [shortIn(shown), shortIn(selected)];
    isSelected = false;
    trim();

    expect(during).toEqual([[3, 4], []]);
    expect([shortIn(shown), shortIn(selected)]).toEqual([[3, 4], [0, 1, 2]]);
  });

  it("leaves the steps that change files, those with entries cut and a reply still missing its earlier steps, and keeps a reply's files", () => {
    const files = [new FileChangeSummary("a.ts", "update", 1, 1, true)];
    const edit = new MessageDetail(0, DetailKind.FileChange, long, { changes: [] }, SampleData.timestamp);
    const patched = step(long, { patch: "@@ -1 +1 @@\n-a\n+b" });
    const cut = new MessageDetail(0, DetailKind.Command, long, { list: [] }, SampleData.timestamp, null, [], [new ContentClip("$.\"payload\".\"list\"", 9)]);
    const partial = reply(3);
    const source = chatOf([reply(0, edit), reply(1, patched), reply(2, cut), partial.withDetails(partial.details, true),
      ...Array.from({ length: 9 }, (_, index) => reply(index + 4).withFiles(files))]);

    trim();

    expect(shortIn(source)).toEqual([4, 5, 6]);
    expect(source.heldAt(4)?.files).toEqual(files);
  });

  it("counts an output the step's text already holds once, and shortens both", () => {
    const shared = (sequence: number): Message => reply(sequence, MessageDetail.fromJson(step(long,
      { command: "run", [ProtocolResources.shellOutputField]: output }).toJson()));
    const source = chatOf(Array.from({ length: 8 }, (_, index) => shared(index)));
    trim();
    const atLimit = shortIn(source);
    source.upsert(shared(8));

    trim();
    const [first] = source.heldAt(0)?.details ?? [];

    expect([atLimit, shortIn(source)]).toEqual([[], [0, 1, 2]]);
    expect(first?.clips.map(t => t.path)).toEqual([ContentClip.pathOf(["text"]), ContentClip.pathOf(["payload", ProtocolResources.shellOutputField])]);
    expect(first?.text.startsWith("$ run\n")).toBe(true);
  });

  it("counts only what it can shorten, so commands kept whole neither make it look nor pass for texts it let go", () => {
    const whole = (sequence: number): Message => reply(sequence, step(output, { command: output, path: output }));
    const mixed = (sequence: number): Message => reply(sequence, step(long, { command: output }));
    const commands = chatOf(Array.from({ length: 16 }, (_, index) => whole(index)));
    const source = chatOf(Array.from({ length: 8 }, (_, index) => mixed(index)));
    trim();
    const atLimit = [shortIn(source), commands.revision(), source.revision()];
    source.upsert(mixed(8));

    trim();
    const past = shortIn(source);
    const revision = source.revision();
    trim();

    expect(atLimit).toEqual([[], 0, 0]);
    expect([past, shortIn(source), source.revision() - revision]).toEqual([[0, 1, 2], [0, 1, 2], 0]);
    expect([commands.revision(), commands.held.every(t => t.details[0]?.clips.length === 0)]).toEqual([0, true]);
  });

  it("looks once for any number of changes in a second, and not at all once disposed", () => {
    budget.dispose();
    budget.schedule();
    budget.schedule();
    const waiting = clock.remaining;
    budget.dispose();

    expect([waiting, clock.remaining]).toEqual([[Resources.stepTextDelayMilliseconds], []]);
  });
});
