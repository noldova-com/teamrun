/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MessageIdParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { DotGap } from "../../../fixtures/dot-gap.fixture";
import { HeardWords } from "../../../fixtures/heard-words.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("HistoryComponent with one live sign", () => {
  const ran = OrderedSteps.ran(0, "Check the list", 1);
  const running = [...ran, OrderedSteps.said(2, "The list is right.", 1), ...OrderedSteps.runs(3, "Open the page", 1)];
  const between = [...ran, OrderedSteps.said(2, "The list is right.", 1), ...OrderedSteps.ran(3, "Open the page", 1)];
  const row = (): HTMLElement => PartReads.one(feed.view.element(), "[data-message-id=m1]");
  const dots = (): readonly number[] => [".name-work .running-dot", ".activity-step .running-dot", ".running-dot"].map(t => feed.all(t).length);
  let feed: OtherChatsFeed;

  const openAsync = async (isLastTextOnly: boolean, status: MessageStatus = MessageStatus.Running): Promise<void> => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 1).put(1, "m0", running, status, 1);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".name-work .name-text")).toHaveLength(1), MarkdownWait.coldImport);
  };

  afterEach(() => feed.release());

  it.each([["on the name row while the steps are folded", true, [1, 0, 1], []], ["before the running step while the steps are shown", false, [0, 1, 1], ["\u00B7"]]] as const)(
    "is one green dot %s, with no spinner", async (_, isLastTextOnly, places, separators) => {
      await openAsync(isLastTextOnly);
      await Wait.until(() => expect(dots()).toEqual(places));

      expect([feed.all("nol-spinner").length, PartReads.texts(row(), ".name-dot"), PartReads.texts(row(), ".step-live-state")])
        .toEqual([0, separators, [Resources.liveStepRunningLabel]]);
    });

  it.each([["folded", true], ["shown", false]] as const)("lets a screen reader hear that the step runs while the steps are %s", async (_, isLastTextOnly) => {
    await openAsync(isLastTextOnly);
    await Wait.until(() => expect(PartReads.texts(row(), ".step-live-state")).toHaveLength(1));
    const heardAsync = async (): Promise<boolean> => (await HeardWords.readAsync()).includes(Resources.liveStepRunningLabel);
    const heard = await heardAsync();
    PartReads.one(row(), ".step-live-state").ariaHidden = "true";

    expect([heard, await heardAsync()]).toEqual([true, false]);
  });

  it("goes to the name row between two steps and back to the next step, and moves no words and no step", async () => {
    await openAsync(false);
    await Wait.until(() => expect(dots()).toEqual([0, 1, 1]));
    const left = (): number => DotGap.textLeftOf(PartReads.one(row(), ".name-text"));
    const height = (): number => PartReads.one(row(), ".nol-message-header").getBoundingClientRect().height;
    const step = (): number => PartReads.one(row(), ".activity-step-glyph").getBoundingClientRect().left;
    const before = [left(), height(), step()];
    await feed.putAsync(1, "m0", between, MessageStatus.Running, 1);
    await Wait.until(() => expect(dots()).toEqual([1, 0, 1]));
    const thinking = [left(), height()];
    await feed.putAsync(1, "m0", [...between, ...OrderedSteps.runs(5, "Try the links", 1)], MessageStatus.Running, 1);
    await Wait.until(() => expect(dots()).toEqual([0, 1, 1]));

    expect([thinking, [left(), height(), step()]]).toEqual([before.slice(0, 2), before]);
  });

  it("is before the step of a later reply under the same name, and not on that name's row", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 1).put(1, "m0", between, MessageStatus.Completed, 1)
      .put(2, "m1", running, MessageStatus.Running, 1);
    await feed.openAsync();

    await Wait.until(() => expect(dots()).toEqual([0, 1, 1]), MarkdownWait.coldImport);
  });

  it("is on the row of a running step that a text follows, and not on the live line that names it again", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 1)
      .put(1, "m0", [...OrderedSteps.runs(0, "Check the list", 1), OrderedSteps.said(1, "I read on.", 1)], MessageStatus.Running, 1);
    await feed.openAsync();

    await Wait.until(() => expect([dots(), feed.all(".run-toggle .running-dot").length]).toEqual([[0, 0, 1], 1]), MarkdownWait.coldImport);
  });

  it("is before the step of a reply right under another chat's message, and not on that line's heading", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 0).reply("I check them.", 1).from("Bob", "Are they right?", 2)
      .put(3, "m0", running, MessageStatus.Running, 3);
    await feed.openAsync();
    const signs = (): readonly number[] => [feed.all(".running-dot").length, feed.all(".work-dot").length];

    await Wait.until(() => expect(signs()).toEqual([1, 0]), MarkdownWait.coldImport);
    await feed.putAsync(3, "m0", between, MessageStatus.Running, 3);
    await Wait.until(() => expect(signs()).toEqual([1, 1]));
  });

  it("is before the step of a reply below a line of another chat's message, whose heading keeps its words in place without it", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 0).reply("I check them.", 1).from("Bob", "Are they right?", 2)
      .reply("I look.", 3).put(4, "m0", running, MessageStatus.Running, 3);
    await feed.openAsync();
    const words = (): number => DotGap.textLeftOf(PartReads.one(feed.view.element(), "nol-teamrun-line-work .work-words"));
    await Wait.until(() => expect([dots(), feed.all(".work-dot").length]).toEqual([[0, 1, 1], 0]), MarkdownWait.coldImport);
    const before = words();
    await feed.putAsync(4, "m0", between, MessageStatus.Running, 3);
    await Wait.until(() => expect([dots(), feed.all(".work-dot").length]).toEqual([[0, 0, 1], 1]));

    expect(words()).toBe(before);
  });

  it("is on the heading of a closed line whose reply runs a step, and before that step once the line is open", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Check the links.", 0).reply("I check them.", 1)
      .put(2, "m1", [WorkingGroup.woke, ...OrderedSteps.runs(1, "Open the page", 1)], MessageStatus.Running, 2);
    await feed.openAsync();
    const signs = (): readonly number[] => [feed.all(".running-dot").length, feed.all(".work-dot").length, feed.all(".work-entry .running-dot").length];
    await Wait.until(() => expect(signs()).toEqual([1, 1, 0]), MarkdownWait.coldImport);
    await feed.clickAsync(".work-open");

    await Wait.until(() => expect(signs()).toEqual([1, 0, 1]));
  });

  it.each([true, false])("stays amber on the name row alone while the reply waits for a permission, with only the last text shown %s", async isLastTextOnly => {
    await openAsync(isLastTextOnly, MessageStatus.AwaitingApproval);

    await Wait.until(() => expect([dots(), feed.all(".name-work .running-dot.waiting").length]).toEqual([[1, 0, 1], 1]));
  });

  it.each([true, false])("takes a waiting teammate out of the queue with the keyboard, once, and leaves the running reply, with only the last text shown %s",
    async isLastTextOnly => {
      feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 1).put(1, "m0", running, MessageStatus.Running, 1)
        .put(2, "m0", [], MessageStatus.Pending, 1, "Bob");
      await feed.openAsync();
      const answer = new DeferredResponse();
      feed.context.answer(MethodName.MessageCancel, () => answer.promise);
      const button = (): HTMLButtonElement => PartReads.buttonOf(feed.all(".turn-remove")[0]);
      await Wait.until(() => expect(feed.all(".turn-remove")).toHaveLength(1), MarkdownWait.coldImport);
      const shown = [button().getAttribute("aria-label"), PartReads.texts(feed.view.element(), ".turn-waiting")];
      button().focus();
      await userEvent.keyboard("{Enter}");
      await Wait.until(() => expect(button().getAttribute("aria-disabled")).toBe("true"));
      await userEvent.keyboard("{Enter}");
      answer.resolve(feed.messageAt(2).toJson());
      await feed.view.settleAsync();

      expect(shown).toEqual([Resources.removeFromQueueLabel, [Resources.waitingTurnWord]]);
      expect(feed.context.allParametersOf(MethodName.MessageCancel)).toEqual([new MessageIdParams("m2").toJson()]);
    });
});
