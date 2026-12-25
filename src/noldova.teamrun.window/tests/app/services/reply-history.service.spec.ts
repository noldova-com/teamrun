/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  ChatIdParams,
  ChatRewoundPayload,
  DetailEventPayload,
  DetailKind,
  EventName,
  MessageDetailsPageParams,
  MessageIdParams,
  MessageStatus,
  MethodName,
  PlansClearedPayload,
  ReplyPage,
  ReplyPanel,
  ReplySummary
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ClockService } from "../../../src/app/services/clock.service";
import { ReplyHistoryService } from "../../../src/app/services/reply-history.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { ReplyHistoryHost } from "../../fixtures/reply-history-host.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ReplyHistoryService", () => {
  let host: ReplyHistoryHost;
  let history: ReplyHistoryService;

  beforeEach(() => {
    host = new ReplyHistoryHost([ReplyHistoryHost.reply("r1", 1), ReplyHistoryHost.reply("r2", 3)]);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: host.context }, { provide: ChatStoreService, useValue: host.store },
        { provide: ClockService, useValue: host.clock }, ReplyHistoryService]
    });
    history = TestBed.inject(ReplyHistoryService);
  });

  afterEach(() => {
    host.store.dispose();
  });

  it("reads nothing before a conversation is open, and no older page when the last one said there is none", async () => {
    host.context.emit(EventName.MessageCreated, ReplyHistoryHost.reply("r3", 5).toJson());
    await host.waitAsync(Resources.replyRefreshDelay);
    await history.loadOlder();
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));

    await history.loadOlder();

    expect(host.context.count(MethodName.MessageActivityPage)).toBe(1);
    expect(host.context.count(MethodName.MessageSummary)).toBe(0);
  });

  it("drops a page or a failure that arrives after another panel was chosen", async () => {
    const first = new DeferredResponse();
    const second = new DeferredResponse();
    const answers = [first, second];
    host.context.answer(MethodName.MessageActivityPage, () => (answers.shift() ?? new DeferredResponse()).promise);
    host.context.answer(MethodName.MessageChangesPage, () => new ReplyPage([], false, false).toJson());

    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(host.context.count(MethodName.MessageActivityPage)).toBe(1));
    history.select("c1", ReplyPanel.Changes);
    first.resolve(host.page());
    await Wait.until(() => expect(history.source()?.items).toEqual([]));
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(host.context.count(MethodName.MessageActivityPage)).toBe(2));
    history.select("c1", ReplyPanel.Changes);
    second.reject(new Error("Too late."));
    await ReplyHistoryHost.settleAsync();

    expect(history.error()).toBeNull();
    expect(history.loading()).toBe(false);
    expect(history.source()?.items).toEqual([]);
  });

  it("asks no page for a panel chosen away from before the chat's own first page is read", async () => {
    host.context.answer(MethodName.MessageChangesPage, () => new ReplyPage([], false, false).toJson());

    history.select("c1", ReplyPanel.Activity);
    history.select("c1", ReplyPanel.Changes);

    await Wait.until(() => expect(history.source()).not.toBeNull());
    expect(host.context.count(MethodName.MessageChangesPage)).toBe(1);
    expect(host.context.count(MethodName.MessageActivityPage)).toBe(0);
  });

  it("remembers that a page misses unreadable messages while its chat stays selected, and not for the next panel", async () => {
    const pages = [host.page(true), host.page(true, true), host.page(false)];
    host.context.answer(MethodName.MessageActivityPage, () => pages.shift() ?? host.page());
    host.context.answer(MethodName.MessageChangesPage, () => new ReplyPage([], false, false).toJson());

    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(history.source()).not.toBeNull());
    const first = history.hasUnreadable();
    await history.loadOlder();
    const second = history.hasUnreadable();
    await history.loadOlder();
    const third = history.hasUnreadable();
    history.select("c1", ReplyPanel.Changes);

    expect([first, second, third, history.hasUnreadable()]).toEqual([false, true, true, false]);
  });

  it("says why a page failed when the runtime rejects it with a plain text", async () => {
    host.context.answer(MethodName.MessageActivityPage, () => Promise.reject("The runtime stopped."));

    history.select("c1", ReplyPanel.Activity);

    await Wait.until(() => expect(history.error()).toBe("The runtime stopped."));
    expect(history.source()).toBeNull();
  });

  it("asks for a panel's first page only once the chat's own first page is read", async () => {
    const read = new DeferredResponse();
    host.context.answer(MethodName.MessagePlanPage, () => new ReplyPage([], false, false).toJson()).answer(MethodName.MessagePage, () => read.promise);
    await host.store.initialize();
    const shown = host.store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(host.context.count(MethodName.MessagePage)).toBe(1));

    history.select(SampleData.conversation.id, ReplyPanel.Plan);
    await ReplyHistoryHost.settleAsync();
    expect(host.context.count(MethodName.MessagePlanPage)).toBe(0);
    expect(history.loading()).toBe(true);
    read.resolve(SampleData.page([], false, false).toJson());
    await shown;

    await Wait.until(() => expect(history.source()).not.toBeNull());
    expect(host.context.count(MethodName.MessagePlanPage)).toBe(1);
    expect(history.loading()).toBe(false);
  });

  it("reads older pages until one adds no reply, though it says there are more", async () => {
    host.context.answer(MethodName.MessageActivityPage, () => host.page(true));
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));

    await history.loadAll();

    expect(host.context.count(MethodName.MessageActivityPage)).toBe(2);
    expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]);
  });

  it("keeps the host.replies it has when an older page fails", async () => {
    host.context.answer(MethodName.MessageActivityPage, () => host.page(true));
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));
    host.context.fail(MethodName.MessageActivityPage, "The page is gone.");

    await history.loadOlder();

    expect(history.error()).toBe("The page is gone.");
    expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]);
  });

  it("reads back the details of a reply the runtime cut, keeping their kinds, until it reaches what it asked for or the reply is gone", async () => {
    const details = [SampleData.detail(0, DetailKind.Command, "step 0"), SampleData.detail(1, DetailKind.Text, "said 1"),
      SampleData.detail(2, DetailKind.Command, "step 2"), SampleData.detail(3, DetailKind.Command, "step 3")];
    const reply = ReplyHistoryHost.reply("r1", 1).withDetails(details);
    const before: (number | null)[] = [];
    host.context.answer(MethodName.MessageDetails, t =>
      reply.withDetails(MessageIdParams.fromJson(t).messageId === "bare" ? [] : details.slice(-1), true).toJson())
      .answer(MethodName.MessageDetailsAfter, () => reply.withDetails(details.slice(-1), true).toJson())
      .answer(MethodName.MessageDetailsPage, t => {
        const params = MessageDetailsPageParams.fromJson(t);
        before.push(params.beforeSequence);
        return params.beforeSequence === 3 ? reply.withDetails(details.slice(1, 3), true).toJson() : reply.withDetails(details.slice(0, 1)).toJson();
      });

    const read = await history.readDetails("r1");
    const later = await history.readDetailsAfter("r1", 1, []);
    const changed = await history.readDetailsAfter("r1", 1, [0]);
    const bare = await history.readDetails("bare");
    host.context.answer(MethodName.MessageDetailsPage, () => null);
    const gone = await history.readDetails("r1");

    expect([read?.hasEarlierDetails, read?.details.map(t => t.sequence)]).toEqual([false, [0, 2, 3]]);
    expect([later?.details.map(t => t.sequence), changed?.details.map(t => t.sequence)]).toEqual([[2, 3], [0, 2, 3]]);
    expect(bare?.details.map(t => t.sequence)).toEqual([0]);
    expect(before).toEqual([3, 1, 3, 3, 1, null]);
    expect(gone).toBeNull();
  });

  it("reads no details for a reply the runtime no longer has", async () => {
    host.context.answer(MethodName.MessageDetails, () => null);

    expect(await history.readDetails("gone")).toBeNull();
  });

  it("reads the newest page again when its conversation is rewound, but not when another is, nor on a resync, which the panel follows", async () => {
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));

    host.context.emit(EventName.ChatRewound, new ChatRewoundPayload("c2", 0).toJson());
    host.context.emit(EventName.StateResyncRequested, null);
    await ReplyHistoryHost.settleAsync();
    expect(host.context.count(MethodName.MessageActivityPage)).toBe(1);
    host.replies.pop();
    host.context.emit(EventName.ChatRewound, new ChatRewoundPayload("c1", 3).toJson());

    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1"]));
    expect(host.context.count(MethodName.MessageActivityPage)).toBe(2);
  });

  it("reads a reply that changed while its page loaded once the page arrives", async () => {
    const answer = new DeferredResponse();
    host.context.answer(MethodName.MessageActivityPage, () => answer.promise);
    history.select("c1", ReplyPanel.Activity);
    const changed = ReplyHistoryHost.reply("r2", 3, "> ls -la\nout");

    host.replies[1] = changed;
    await host.touchAsync(changed);
    expect(host.context.count(MethodName.MessageSummary)).toBe(0);
    answer.resolve(host.page());

    await Wait.until(() => expect(history.source()?.items.at(-1)?.preview.toJson()).toEqual(ReplySummary.fromMessage(changed).preview.toJson()));
  });

  it("keeps only the summary read after a reply's last change", async () => {
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));
    const answers = [new DeferredResponse(), new DeferredResponse()];
    const reads = [...answers];
    host.context.answer(MethodName.MessageSummary, () => (reads.shift() ?? new DeferredResponse()).promise);
    const earlier = ReplyHistoryHost.reply("r2", 3, "> earlier\nout");
    const later = ReplyHistoryHost.reply("r2", 3, "> later\nout");

    await host.touchAsync(earlier);
    await host.touchAsync(later);
    answers[1]?.resolve(ReplyHistoryHost.summary(later));
    answers[0]?.resolve(ReplyHistoryHost.summary(earlier));
    await ReplyHistoryHost.settleAsync();

    expect(host.context.count(MethodName.MessageSummary)).toBe(2);
    expect(history.source()?.items.at(-1)?.preview.toJson()).toEqual(ReplySummary.fromMessage(later).preview.toJson());
  });

  it("forgets the finished state every kept reply's plan showed, so each shows its plan's own state when it is drawn again", () => {
    const [first, second] = [history.expansionOf("r1"), history.expansionOf("r2")];
    first.planFinished.set(false);
    second.planFinished.set(true);
    first.planChoice.set(true);
    history.forgetShownPlans();

    expect([first.planFinished(), second.planFinished(), first.planChoice(), history.expansionOf("r1")]).toEqual([null, null, true, first]);
  });

  describe("reading an opened reply for a copy", () => {
    const readingAsync = async (): Promise<readonly DeferredResponse[]> => {
      const reads = [new DeferredResponse(), new DeferredResponse()];
      const answers = [...reads];
      host.context.answer(MethodName.MessageDetails, () => (answers.shift() ?? new DeferredResponse()).promise);
      history.select("c1", ReplyPanel.Activity);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));
      return reads;
    };
    const shown = (): string | undefined => history.shownDetailsOf("r1")?.details[0]?.text;

    it("asks once while the read runs, ends the rows' read after it, and keeps the details until the reply changes", async () => {
      const reads = await readingAsync();
      history.readOpened("r1");
      history.readOpened("r1");
      const ended: string[] = [];
      const rows = history.source()?.readAsync(0, 2).then(t => ended.push(...t.map(u => u.preview.id)));
      await ReplyHistoryHost.settleAsync();
      const before = [...ended];

      reads[0]?.resolve(ReplyHistoryHost.reply("r1", 1).toJson());
      await rows;
      const kept = shown();
      host.context.emit(EventName.MessageUpdated, ReplyHistoryHost.reply("r1", 1).toJson());

      expect([before, ended]).toEqual([[], ["r1", "r2"]]);
      expect(host.context.count(MethodName.MessageDetails)).toBe(1);
      expect([kept, shown()]).toEqual(["> ls\nout", undefined]);
    });

    it("gives the rows when the reply's read for a copy fails, and asks again the next time", async () => {
      const reads = await readingAsync();
      history.readOpened("r1");
      const rows = history.source()?.readAsync(0, 1);
      reads[0]?.reject(new Error("Gone."));
      const given = await rows;
      await ReplyHistoryHost.settleAsync();
      const failed = shown();

      history.readOpened("r1");
      reads[1]?.resolve(ReplyHistoryHost.reply("r1", 1).toJson());
      await history.source()?.readAsync(0, 1);

      expect(given?.map(t => t.preview.id)).toEqual(["r1"]);
      expect([failed, shown()]).toEqual([undefined, "> ls\nout"]);
    });

    it("keeps nothing of a reply that changed while it was read, or that is gone", async () => {
      const reads = await readingAsync();
      history.readOpened("r1");
      host.context.emit(EventName.MessageUpdated, ReplyHistoryHost.reply("r1", 1).toJson());
      reads[0]?.resolve(ReplyHistoryHost.reply("r1", 1).toJson());
      await history.source()?.readAsync(0, 1);
      const changed = shown();
      await ReplyHistoryHost.settleAsync();

      history.readOpened("r1");
      reads[1]?.resolve(null);
      await history.source()?.readAsync(0, 1);

      expect([changed, shown()]).toEqual([undefined, undefined]);
      expect(host.context.count(MethodName.MessageDetails)).toBe(2);
    });

    it("keeps nothing of a read that ends after the panel was opened again, and leaves the newer read alone", async () => {
      const reads = await readingAsync();
      history.readOpened("r1");
      history.retry();
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));
      history.readOpened("r1");
      reads[0]?.resolve(ReplyHistoryHost.reply("r1", 1, "> old").toJson());
      await ReplyHistoryHost.settleAsync();
      const early = shown();
      history.readOpened("r1");

      reads[1]?.resolve(ReplyHistoryHost.reply("r1", 1, "> new").toJson());
      await history.source()?.readAsync(0, 1);

      expect([early, shown()]).toEqual([undefined, "> new"]);
      expect(host.context.count(MethodName.MessageDetails)).toBe(2);
    });

    it("gives way to the details a drawn row reads", async () => {
      const reads = await readingAsync();
      history.readOpened("r1");
      reads[0]?.resolve(ReplyHistoryHost.reply("r1", 1, "> copied").toJson());
      await history.source()?.readAsync(0, 1);
      const drawn = ReplyHistoryHost.reply("r1", 1, "> drawn");

      history.keepShownDetails(drawn);
      const kept = shown();
      history.dropShownDetails(drawn);

      expect([kept, shown()]).toEqual(["> drawn", undefined]);
    });
  });

  it("finds no reply before a panel is chosen", async () => {
    expect(await history.indexOf("r1")).toBeNull();
    expect(host.context.count(MethodName.MessageActivityPage)).toBe(0);
  });

  it("adds the first reply to an empty feed", async () => {
    host.replies = [];
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(history.source()?.items).toEqual([]));
    const added = ReplyHistoryHost.reply("r1", 1);
    host.replies.push(added);

    await host.touchAsync(added);

    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1"]));
  });

  it("leaves out a reply older than the pages it has read", async () => {
    host.replies = [ReplyHistoryHost.reply("r5", 5), ReplyHistoryHost.reply("r7", 7)];
    host.context.answer(MethodName.MessageActivityPage, () => host.page(true));
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r5", "r7"]));
    const older = ReplyHistoryHost.reply("r1", 1);
    host.replies.push(older);

    await host.touchAsync(older);

    expect(host.context.count(MethodName.MessageSummary)).toBe(1);
    expect(ReplyHistoryHost.idsOf(history)).toEqual(["r5", "r7"]);
  });

  it("says why a reply could not be read again, but not once another conversation is open", async () => {
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));
    host.context.fail(MethodName.MessageSummary, "The reply is locked.");
    await host.touchAsync(ReplyHistoryHost.reply("r2", 3));
    await Wait.until(() => expect(history.error()).toBe("The reply is locked."));
    host.context.answer(MethodName.MessageSummary, () => Promise.reject("The runtime stopped."));
    await host.touchAsync(ReplyHistoryHost.reply("r2", 3));
    await Wait.until(() => expect(history.error()).toBe("The runtime stopped."));

    const late = new DeferredResponse();
    host.context.answer(MethodName.MessageSummary, () => late.promise);
    await host.touchAsync(ReplyHistoryHost.reply("r2", 3));
    history.select(null, ReplyPanel.Activity);
    late.reject(new Error("Too late."));
    await ReplyHistoryHost.settleAsync();

    expect(history.error()).toBeNull();
  });

  it("reads a reply changed twice within the delay once, when the delay since its first change ends", async () => {
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));

    host.context.emit(EventName.DetailAppended, new DetailEventPayload("r2", ReplyHistoryHost.command(1)).toJson());
    await host.waitAsync(Resources.replyRefreshDelay / 2);
    host.context.emit(EventName.DetailAppended, new DetailEventPayload("r2", ReplyHistoryHost.command(2)).toJson());
    await host.waitAsync(Resources.replyRefreshDelay / 2 - 1);

    expect(host.clock.remaining).toEqual([1]);
    expect(host.context.count(MethodName.MessageSummary)).toBe(0);
    await host.waitAsync(1);
    expect(host.context.count(MethodName.MessageSummary)).toBe(1);
  });

  it("reads nothing for a change it was about to read when another conversation opens", async () => {
    history.select("c1", ReplyPanel.Activity);
    await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["r1", "r2"]));

    host.context.emit(EventName.DetailAppended, new DetailEventPayload("r2", ReplyHistoryHost.command(1)).toJson());
    history.select(null, ReplyPanel.Activity);
    await host.waitAsync(Resources.replyRefreshDelay * 2);

    expect(host.context.count(MethodName.MessageSummary)).toBe(0);
  });

  describe("clearing finished plans", () => {
    let cleared: string[];

    beforeEach(() => {
      host.replies = [ReplyHistoryHost.planned("p1", 1, MessageStatus.Completed), ReplyHistoryHost.planned("p2", 3, MessageStatus.Running, true), ReplyHistoryHost.planned("p3", 5, MessageStatus.Running),
        ReplyHistoryHost.planned("p4", 7, MessageStatus.AwaitingApproval)];
      cleared = ["p1", "p2"];
      host.context.answer(MethodName.MessagePlanPage, () => host.page())
        .answer(MethodName.PlanClearFinished, t => new PlansClearedPayload(ChatIdParams.fromJson(t).chatId, SampleData.timestamp, cleared).toJson());
    });

    it("counts an ended or approved plan as finished, and one that runs or waits for approval as not", async () => {
      history.select("c1", ReplyPanel.Plan);

      await Wait.until(() => expect(ReplyHistoryHost.plansIn(history)).toEqual(["p1:true", "p2:true", "p3:false", "p4:false"]));
    });

    it("asks the runtime to clear the open chat's finished plans and drops the ones it cleared, keeping the rest", async () => {
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      const clearing = history.clearFinishedPlans();
      expect(history.clearing()).toBe(true);
      await clearing;

      expect(ChatIdParams.fromJson(host.context.parametersOf(MethodName.PlanClearFinished) ?? null).chatId).toBe("c1");
      expect(ReplyHistoryHost.idsOf(history)).toEqual(["p3", "p4"]);
      expect(history.clearing()).toBe(false);
      expect(history.clearError()).toBeNull();
    });

    it("clears only once while a clear is under way, and not at all with no chat open", async () => {
      await history.clearFinishedPlans();
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      await Promise.all([history.clearFinishedPlans(), history.clearFinishedPlans()]);

      expect(host.context.count(MethodName.PlanClearFinished)).toBe(1);
    });

    it("says why a clear failed, keeps the plans, and forgets the failure when the chat opens again", async () => {
      host.context.answer(MethodName.PlanClearFinished, () => Promise.reject(new Error("The runtime stopped.")));
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      await history.clearFinishedPlans();

      expect(history.clearError()).toBe("The runtime stopped.");
      expect(history.clearing()).toBe(false);
      expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]);
      history.retry();
      expect(history.clearError()).toBeNull();
    });

    it("says a failure the runtime gives as plain text, and drops a failure that comes after another chat opened", async () => {
      const answer = new DeferredResponse();
      host.context.answer(MethodName.PlanClearFinished, () => answer.promise);
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      const late = history.clearFinishedPlans();
      history.select(null, ReplyPanel.Plan);
      answer.reject("Too late.");
      await late;

      expect(history.clearError()).toBeNull();
      expect(history.clearing()).toBe(false);
      host.context.answer(MethodName.PlanClearFinished, () => Promise.reject("The runtime stopped."));
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));
      await history.clearFinishedPlans();
      expect(history.clearError()).toBe("The runtime stopped.");
    });

    it("drops a clear that answers after another chat opened", async () => {
      const answer = new DeferredResponse();
      host.context.answer(MethodName.PlanClearFinished, () => answer.promise);
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      const late = history.clearFinishedPlans();
      history.select("c1", ReplyPanel.Plan);
      answer.resolve(new PlansClearedPayload("c1", SampleData.timestamp, ["p1"]).toJson());
      await late;
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      expect(history.clearing()).toBe(false);
    });

    it("drops plans another window cleared in the open chat, and ignores a clear of another chat or panel", async () => {
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));

      host.context.emit(EventName.PlansCleared, new PlansClearedPayload("c2", SampleData.timestamp, ["p1"]).toJson());
      expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]);
      host.context.emit(EventName.PlansCleared, new PlansClearedPayload("c1", SampleData.timestamp, ["p2"]).toJson());
      expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p3", "p4"]);
      history.select("c1", ReplyPanel.Activity);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]));
      host.context.emit(EventName.PlansCleared, new PlansClearedPayload("c1", SampleData.timestamp, ["p1"]).toJson());
      expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3", "p4"]);
    });

    it("drops a teammate's unfinished plan once a newer plan of that teammate arrives, keeping its finished plan and another teammate's", async () => {
      host.replies = [ReplyHistoryHost.planned("p1", 1, MessageStatus.Cancelled, false, "ada"), ReplyHistoryHost.planned("p2", 3, MessageStatus.Cancelled, false, "bo"),
        ReplyHistoryHost.planned("p3", 5, MessageStatus.Completed, true, "ada")];
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2", "p3"]));
      const newer = ReplyHistoryHost.planned("p4", 7, MessageStatus.Running, false, "ada");
      host.replies.push(newer);

      await host.touchAsync(newer);

      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p2", "p3", "p4"]));
    });

    it("drops a stopped plan with no teammate once the same provider's newer plan with no teammate arrives, keeping another provider's", async () => {
      host.replies = [ReplyHistoryHost.planned("p1", 1, MessageStatus.Cancelled, false, null, "a1"),
        ReplyHistoryHost.planned("p2", 3, MessageStatus.Cancelled, false, null, "a2")];
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1", "p2"]));
      const newer = ReplyHistoryHost.planned("p3", 5, MessageStatus.Running, false, null, "a1");
      host.replies.push(newer);

      await host.touchAsync(newer);

      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p2", "p3"]));
    });

    it("reads the newest plans again when a clear empties the loaded ones and older ones remain", async () => {
      const pages = [new ReplyPage([ReplySummary.fromMessage(ReplyHistoryHost.planned("p1", 1, MessageStatus.Completed))], true, false).toJson(),
        new ReplyPage([ReplySummary.fromMessage(ReplyHistoryHost.planned("p0", 0, MessageStatus.Running))], false, false).toJson()];
      host.context.answer(MethodName.MessagePlanPage, () => pages.shift() ?? null);
      cleared = ["p1"];
      history.select("c1", ReplyPanel.Plan);
      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p1"]));
      expect(history.hasMore()).toBe(true);

      await history.clearFinishedPlans();

      await Wait.until(() => expect(ReplyHistoryHost.idsOf(history)).toEqual(["p0"]));
      expect(history.hasMore()).toBe(false);
      expect(host.context.count(MethodName.MessagePlanPage)).toBe(2);
    });
  });
});
