/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ContentClip, ContentRange, DetailKind, MessageDetail, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with more step text than the window keeps", () => {
  const lines = Array.from({ length: 100 }, (_, index) => `line ${index} of the output`).join("\n");
  const large = "o".repeat(Resources.stepTextLimit / 8 - 2 * lines.length);
  const patience = { timeout: Resources.stepTextDelayMilliseconds * 10 };
  let feed: OtherChatsFeed;

  const stepOf = (sequence: number, text: string): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `$ ls\n${text}`, { command: "ls" }, SampleData.timestamp);
  const answerOf = (index: number): MessageDetail => new MessageDetail(1, DetailKind.Text, `Answer ${index}.`, null, SampleData.timestamp);
  const shortened = (): number[] => Required.of(feed.view.store().historyOf("c1")).held.filter(t => t.details.some(u => u.isPartial)).map(t => t.sequence);
  const goOver = async (first: number): Promise<void> => {
    for (const sequence of [first, first + 1])
      await feed.appendAsync(15, stepOf(sequence, large));
  };
  const placeOf = (messageId: string): readonly number[] => {
    const viewport = Required.of(feed.view.viewport());
    return [Math.round(feed.topOf(messageId)), Math.round(viewport.scrollTop), viewport.scrollHeight];
  };

  const openAsync = async (steered = false): Promise<void> => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(`$ ls\n${lines}`, lines.length + 5, true).toJson());
    feed.own("Go.", 0);
    if (steered)
      feed.replyWith([
        new MessageDetail(0, DetailKind.Text, "Starting.", null, OtherChatsFeed.at(0)),
        new MessageDetail(1, DetailKind.Command, `$ ls\n${lines}`, { command: "ls" }, OtherChatsFeed.at(0.01)),
        new MessageDetail(2, DetailKind.Text, "Answer 0.", null, OtherChatsFeed.at(0.015))
      ], 0).steer("List files.", 0.005, "m1");
    else
      feed.replyWith([stepOf(0, lines), answerOf(0)], 0).own("Go.", 1);
    feed.replyWith([stepOf(0, lines), answerOf(1)], 1);
    for (let index = 2; index < 9; index++)
      feed.own("Go.", index).replyWith([stepOf(0, large), answerOf(index)], index);
    for (let index = 9; index < 25; index++)
      feed.own("Go.", index).reply("A long answer. ".repeat(60), index);
    await feed.openAsync();
  };

  afterEach(() => {
    getSelection()?.removeAllRanges();
    feed.release();
  });

  it("lets the texts of the farthest steps go without moving what is read, and reads one back once its step is opened", async () => {
    await openAsync();
    await feed.scrollToEndAsync();
    const before = placeOf("m49");

    await goOver(2);
    await Wait.until(() => expect(shortened()).toEqual([1, 3, 5, 7, 9]), patience);
    await feed.view.settleAsync();
    const after = placeOf("m49");
    const reads = feed.context.count(MethodName.MessageContentRead);
    await feed.scrollToAsync("m49", -100_000);
    const closed = [feed.context.count(MethodName.MessageContentRead), feed.all("[data-message-id=m1] .run-toggle").length];
    await feed.clickAsync("[data-message-id=m1] .run-toggle");
    await Wait.until(() => expect(feed.all("[data-message-id=m1] .nol-tool-call-output")[0]?.textContent).toContain("line 99 of the output"), patience);

    expect(after).toEqual(before);
    expect([reads, closed]).toEqual([0, [0, 1]]);
    expect(Required.of(feed.view.store().historyOf("c1")).heldAt(1)?.details[0]?.clips)
      .toEqual([new ContentClip(ContentClip.pathOf([ProtocolResources.textField]), lines.length + 5)]);
  });

  it.each([false, true])("keeps an open step offscreen and releases a closed one (steered: %s)", async steered => {
    await openAsync(steered);
    await feed.scrollToAsync("m1");
    await feed.clickAsync("[data-message-id=m1] .run-toggle");
    await feed.clickAsync("[data-message-id=m3] .run-toggle");
    await feed.clickAsync("[data-message-id=m3] .run-toggle");
    await feed.scrollToEndAsync();

    await goOver(2);
    await Wait.until(() => expect(shortened()).toEqual([3, 5, 7, 9]), patience);
    await feed.scrollToAsync("m49", -100_000);

    expect(feed.all("[data-message-id=m1] .nol-tool-call-output")[0]?.textContent).toContain("line 99 of the output");
    expect(feed.context.count(MethodName.MessageContentRead)).toBe(0);
  });

  it("keeps every text while something in the chat is selected, and lets them go at the next change after that", async () => {
    await openAsync();
    await feed.scrollToEndAsync();
    Required.of(getSelection()).selectAllChildren(Required.of(feed.all("[data-message-id=m49]")[0]));
    let looks = 0;
    const source = Required.of(feed.view.store().historyOf("c1"));
    const hasSelection = source.hasSelection.bind(source);
    vi.spyOn(source, "hasSelection").mockImplementation(() => {
      looks++;
      return hasSelection();
    });

    await goOver(2);
    await Wait.until(() => expect(looks).toBeGreaterThan(0), patience);
    const selected = shortened();
    getSelection()?.removeAllRanges();
    await feed.appendAsync(15, stepOf(4, "done"));

    await Wait.until(() => expect(shortened()).toEqual([1, 3, 5, 7, 9]), patience);
    expect(selected).toEqual([]);
  });
});
