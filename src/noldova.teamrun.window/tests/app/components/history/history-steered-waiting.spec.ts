/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { DetailKind, EventName, MessageDetail, MessageIdParams, MessageStatus, MethodName, ProviderKind } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { ChatAction } from "../../../../src/app/enums/chat-action";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SteerOfferCase } from "../../../fixtures/steer-offer-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent's Steer on a waiting message from another chat", () => {
  const step = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tests" }, OtherChatsFeed.at(1));
  const text = (payload: JsonObject): JsonObject => ({ details: [new MessageDetail(0, DetailKind.Text, "The patch is ready.", payload, OtherChatsFeed.at(2)).toJson()] });
  const mention = (id: string): JsonObject => ({ teammateId: id, name: id });
  let feed: OtherChatsFeed;

  beforeEach(() => {
    const kind = ProviderKind.fromJson({ ...SampleData.codex.toJson(), abilities: SampleData.abilities().toJson() });
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false).own("Build it.", 0);
    feed.context.answer(MethodName.ProviderKindList, () => [kind.toJson(), SampleData.claude.toJson()]);
    feed.put(1, "m0", [step], MessageStatus.Running, 1).from("Mira", "The patch is ready.", 2).put(3, "m2", [], MessageStatus.Pending, 2)
      .from("Bob", "The map is new.", 3).put(5, "m4", [], MessageStatus.Pending, 3);
  });

  afterEach(() => feed.release());

  const openAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".work-remove, .work-waiting, .line-waiting").length).toBeGreaterThan(0), MarkdownWait.coldImport);
    if (feed.all(".work-remove").length === 0)
      await feed.clickAsync(":is(.work-waiting, .line-waiting)");
    await Wait.until(() => expect(feed.all(".work-remove").length).toBeGreaterThan(0));
  };
  const steers = (): readonly (string | null)[] => feed.all(".work-steer").map(t => t.getAttribute("aria-disabled"));
  const words = (): readonly string[] => feed.shownTexts(".work-entry .work-waits");
  const asked = (): readonly unknown[] => feed.context.allParametersOf(MethodName.MessageSteer);

  it("gives each waiting message its own button before Remove, and asks once for the pressed one", async () => {
    const answer = new DeferredResponse();
    feed.context.answer(MethodName.MessageSteer, () => answer.promise);
    await openAsync();
    await Wait.until(() => expect(steers()).toEqual([null, null]));
    const places = feed.all(".work-steer").map((t, index) =>
      t.getBoundingClientRect().right <= Required.of(feed.all(".work-remove")[index]).getBoundingClientRect().left);
    await feed.clickAsync(".work-steer", 1);
    await feed.clickAsync(".work-steer", 1);
    const during = steers();
    answer.resolve(feed.messageAt(4).toJson());
    await feed.view.settleAsync();

    expect(places).toEqual([true, true]);
    expect(asked()).toEqual([new MessageIdParams("m5").toJson()]);
    expect(during).toEqual([null, "true"]);
  });

  it("says that a steered message goes in and can't be steered twice, and offers Steer again when the reply refuses it", async () => {
    await openAsync();
    await Wait.until(() => expect(steers()).toEqual([null, null]));
    await feed.changeMessageAsync(2, text({ steered: true }));
    const during = [words(), steers()];
    await feed.clickAsync(".work-steer");
    const pressed = asked().length;
    await feed.changeMessageAsync(2, text({ steered: false }));

    expect(during).toEqual([[Resources.workSteers.trim(), Resources.workWaits.trim()], ["true", null]]);
    expect(pressed).toBe(0);
    expect([words(), steers()]).toEqual([[Resources.workWaits.trim(), Resources.workWaits.trim()], [null, null]]);
  });

  it.each(["{Enter}", " "])("steers from the keyboard with %j", async key => {
    feed.context.answer(MethodName.MessageSteer, () => feed.messageAt(2).toJson());
    await openAsync();
    await Wait.until(() => expect(steers()).toHaveLength(2));
    Required.of(feed.all(".work-steer")[0]).focus();
    await userEvent.keyboard(key);

    await Wait.until(() => expect(asked()).toEqual([new MessageIdParams("m3").toJson()]));
  });

  it("says why a message couldn't be steered, and offers Steer again", async () => {
    feed.context.fail(MethodName.MessageSteer, "The reply no longer waits.");
    await openAsync();
    await Wait.until(() => expect(steers()).toHaveLength(2));
    await feed.clickAsync(".work-steer");

    await Wait.until(() => expect(feed.context.noticeText()).toContain("The reply no longer waits."));
    expect([feed.context.shownNotices().at(-1)?.title, steers()]).toEqual([Resources.chatActionTitles[ChatAction.SteerMessage], [null, null]]);
  });

  it.each([
    new SteerOfferCase("it was sent as urgent", 2, text({ urgent: true }), 1),
    new SteerOfferCase("it names several teammates", 2, { mentions: [mention("lead"), mention("ada")] }, 1),
    new SteerOfferCase("the command line sent it", 2,
      { sender: { chatId: "c1", teammateId: null, name: "teamrun send", outside: true, commandLine: true } }, 1, 1),
    new SteerOfferCase("it is a wake", 2, text({ source: "chatWake", wakeId: "w", wakeSourceMessageId: "m1", wakeChatId: "c2",
      wakeReplies: [{ name: "Mira", status: MessageStatus.Completed, text: "Done." }] }), 1),
    new SteerOfferCase("another teammate's reply runs", 1, { teammateId: "ada", teammateName: "Ada" }, 0),
    new SteerOfferCase("the running reply waits for an answer", 1, { status: MessageStatus.AwaitingApproval }, 2),
    new SteerOfferCase("no reply runs", 1, { status: MessageStatus.Completed, endedAt: OtherChatsFeed.at(1) }, 0)
  ])("offers only the Steers that can go in when $name", async ({ index, facts, steers: offered, removes }) => {
    feed.change(index, facts);
    await openAsync();
    await Wait.until(() => expect(feed.view.store().kinds()).toHaveLength(2));
    await feed.view.settleAsync();

    expect([feed.all(".work-steer").length, feed.all(".work-remove").length]).toEqual([offered, removes]);
  });

  it("offers no Steer once the running reply's provider can't take a message", async () => {
    await openAsync();
    await Wait.until(() => expect(steers()).toHaveLength(2));
    feed.context.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson()]);
    feed.context.emit(EventName.ProviderKindsChanged, null);

    await Wait.until(() => expect([steers(), feed.all(".work-remove").length]).toEqual([[], 2]));
  });
});
