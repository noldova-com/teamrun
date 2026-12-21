/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Approval, ApprovalKind, ApprovalQuestion, ApprovalStatus, DetailKind, MessageDetail, MessageStatus, MethodName, QuestionOption
} from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";

describe("HistoryComponent's name row over lines that stay in view and lines that fold", () => {
  const at = OtherChatsFeed.at(0);
  const people = ["Ada", "Bob", "Carol", "Dan"];
  const states = [
    { state: "whose reply runs", status: MessageStatus.Running },
    { state: "whose message waits for its turn", status: MessageStatus.Pending }
  ];
  const mixes = [{ folded: 0, inView: 1 }, { folded: 0, inView: 3 }, { folded: 1, inView: 1 }, { folded: 2, inView: 2 }];
  const command = (sequence: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: `tu-${sequence}`, title: "Run the tests" }, at);
  const text = (sequence: number, words: string): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, at);
  const asking = (id: string, kind: ApprovalKind): Approval => new Approval(`a-${id}`, id, kind, "ask", "Which trail?", null, SampleData.approval.options,
    ApprovalStatus.Pending, null, at, null, kind !== ApprovalKind.Question ? []
      : [new ApprovalQuestion("trail", "Trail", "Which trail?", [new QuestionOption("Lake", "The short one")], false, false, false)]);
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
    feed.view.element().style.height = "1400px";
    feed.own("Check the release.", 0).put(1, "m0", [command(0), text(1, "The checks run.")], MessageStatus.Completed, 0);
  });

  afterEach(() => feed.release());

  const line = (index: number, status: MessageStatus): string => {
    const asked = 2 + index * 3;
    const end = status === MessageStatus.Completed ? [text(1, ".")] : [];
    feed.from(Required.of(people[index]), "Is it ready?", asked)
      .put(asked + 1, `m${asked}`, status === MessageStatus.Pending ? [] : [command(0), ...end], status, asked)
      .put(asked + 2, "m1", [text(0, `Check ${index} passed.`)], MessageStatus.Completed, asked);
    return `m${asked + 1}`;
  };
  const named = (): readonly string[] => feed.all(".name-work").filter(t => t.getBoundingClientRect().height > 0)
    .map(t => Required.of(t.querySelector(".name-text")).textContent.trim());
  const lines = (): number => feed.all("nol-teamrun-work-line").filter(t => t.getBoundingClientRect().height > 0).length;
  const words = (names: readonly string[], replies: number): string => {
    const received = names.length === 0 ? [] : [`${names.length} message${names.length === 1 ? "" : "s"} from ${names.join(", ")}`];
    return [`Worked for ${replies}s`, ...received].join(" \u00b7 ");
  };

  it.each(states.flatMap(t => mixes.map(mix => ({ ...t, ...mix }))))(
    "leaves out $inView in view $state beside $folded folded, and counts each from the moment it folds", async ({ status, folded, inView }) => {
      const count = folded + inView;
      const open = people.slice(0, count).map((_, index) => line(index, index < folded ? MessageStatus.Completed : status)).slice(folded);
      await feed.openAsync();
      const seen = [[named(), lines()]];
      const expected = [[[words(people.slice(0, folded), 1 + count + folded)], inView]];
      for (const [index, id] of open.entries()) {
        const ended = folded + index + 1;
        const sequence = Number(id.slice(1));
        await feed.putAsync(sequence, `m${sequence - 1}`, [command(0), text(1, ".")], MessageStatus.Completed, sequence - 1);
        seen.push([named(), lines()]);
        expected.push([[words(people.slice(0, ended), 1 + count + ended)], count - ended]);
      }

      expect(seen).toEqual(expected);
    });

  it.each([ApprovalKind.Command, ApprovalKind.Question].flatMap(kind => mixes.map(mix => ({ kind, ...mix }))))(
    "counts the messages of $folded folded lines and of $inView whose reply shows a $kind of its own, and lists that reply in no line",
    async ({ kind, folded, inView }) => {
      const count = folded + inView;
      const statuses = people.slice(0, count).map((_, index) => index < folded ? MessageStatus.Completed : MessageStatus.AwaitingApproval);
      const open = statuses.map((t, index) => line(index, t)).slice(folded);
      feed.context.answer(MethodName.ApprovalList, () => open.map(t => asking(t, kind).toJson()));
      await feed.openAsync();
      const counted = words(people.slice(0, count), 0).slice(words([], 0).length);
      const shown = (): readonly (string | undefined)[] => feed.all("nol-teamrun-history-message").filter(t => t.getBoundingClientRect().height > 1)
        .map(t => t.dataset["messageId"]);

      expect(named()).toHaveLength(1);
      expect(Required.of(named()[0]).endsWith(counted)).toBe(true);
      expect(lines()).toBe(0);
      expect(shown()).toEqual(expect.arrayContaining(open));
    });

  it("leaves out the time of an ended reply too while its line stays in view for another that runs", async () => {
    feed.from("Ada", "Is it ready?", 1).put(3, "m2", [command(0), text(1, ".")], MessageStatus.Completed, 1)
      .from("Bob", "And the notes?", 2).put(5, "m4", [command(0)], MessageStatus.Running, 2);
    await feed.openAsync();
    const before = [named(), lines()];
    await feed.putAsync(5, "m4", [command(0), text(1, ".")], MessageStatus.Completed, 2);

    expect([before, [named(), lines()]]).toEqual([[[words([], 1)], 1], [[words(["Ada", "Bob"], 3)], 0]]);
  });

  it("shows no count and nothing to open while the only line under the name is in view", async () => {
    feed.put(1, "m0", [text(0, "The checks run.")], MessageStatus.Completed, 0).from("Ada", "Is it ready?", 1)
      .put(3, "m2", [command(0)], MessageStatus.Running, 1);
    await feed.openAsync();
    const names = (): readonly number[] => [named().length, feed.all(".name-work .activity-toggle").length, lines()];
    const before = names();
    await feed.putAsync(3, "m2", [command(0), text(1, ".")], MessageStatus.Completed, 1);

    expect([before, names(), named()]).toEqual([[0, 0, 1], [1, 1, 0], ["Worked for 2s \u00b7 1 message from Ada"]]);
  });
});
