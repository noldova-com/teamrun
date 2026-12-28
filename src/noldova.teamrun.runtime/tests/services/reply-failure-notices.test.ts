/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CommandRun, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { FullAccounts } from "@noldova/teamrun.core";
import {
  ChatIdParams,
  DetailKind,
  Event,
  EventName,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  ObservedSettings,
  Provenance,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { type IShownChats, ReplyFailureNotices, Resources, WrittenTimes } from "@noldova/teamrun.runtime";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";
import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

class ShownWindows implements IShownChats {
  public readonly shown: Set<string> = new Set();
  public readonly listeners: Set<(chatId: string) => void> = new Set();

  public isShown(chatId: string): boolean {
    return this.shown.has(chatId);
  }

  public onShown(listener: (chatId: string) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  public show(chatId: string): void {
    this.shown.add(chatId);
    for (const listener of [...this.listeners])
      listener(chatId);
  }
}

@TestClass
export class ReplyFailureNoticesTests {
  private static readonly time: string = "2026-10-24T08:00:00.000Z";
  private static readonly back: string = new Date(new Date(ReplyFailureNoticesTests.time).setHours(18, 0, 0, 0)).toISOString();

  @TestMethod
  public postsAReplyThatFailedWhileNoWindowShowsItsChatAndDismissesItOnceAWindowShowsIt(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    windows.shown.add("c2");
    using notices = new ReplyFailureNotices(context, windows, new WrittenTimes(new DeclaredSettings()));

    notices.onEvent(ReplyFailureNoticesTests.updated("m1", "c1", MessageAuthor.Provider, MessageStatus.Failed, "Alice", "The provider stopped."));
    notices.onEvent(ReplyFailureNoticesTests.updated("m2", "c2", MessageAuthor.Provider, MessageStatus.Failed, "Bob", "Offline"));
    notices.onEvent(ReplyFailureNoticesTests.updated("m3", "c3", MessageAuthor.Provider, MessageStatus.Completed, "Bob", null));
    notices.onEvent(ReplyFailureNoticesTests.updated("m4", "c4", MessageAuthor.User, MessageStatus.Failed, null, null));
    const created = ReplyFailureNoticesTests.message("m5", "c5", MessageAuthor.Provider, MessageStatus.Failed, null, null);
    notices.onEvent(new Event(EventName.MessageCreated, created.toJson()));
    const posted = context.shownNotices();
    windows.show("c1");

    Assert.areEqual(JSON.stringify([["teamrun.replyFailed", "c1", "Alice's reply failed", "The provider stopped.", NotificationSeverity.Error, []]]),
      JSON.stringify(posted.map(t => [t.kind.text, t.key, t.title, t.text, t.severity, t.actions])));
    const open = new CommandRun(QualifiedName.parse("teamrun.openChat"), { chatId: "c1" });
    Assert.areEqual(JSON.stringify(open.toJson()), JSON.stringify(posted[0]?.open?.toJson()));
    Assert.areEqual(0, context.shownNotices().length);
  }

  @TestMethod
  public replacesAChatsNoticeOnItsNextFailureAndDismissesItWithTheChatOrOnDisposal(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    const notices = new ReplyFailureNotices(context, windows, new WrittenTimes(new DeclaredSettings()));

    notices.onEvent(ReplyFailureNoticesTests.updated("m1", "c1", MessageAuthor.Provider, MessageStatus.Failed, null, " "));
    notices.onEvent(ReplyFailureNoticesTests.updated("m2", "c1", MessageAuthor.Provider, MessageStatus.Failed, "Alice", "Offline"));
    notices.onEvent(ReplyFailureNoticesTests.updated("m3", "c2", MessageAuthor.Provider, MessageStatus.Failed, null, null));
    const replaced = context.shownNotices().map(t => [t.key, t.title, t.text]);
    notices.onEvent(new Event(EventName.ChatDeleted, new ChatIdParams("c1").toJson()));
    const afterDelete = context.shownNotices().map(t => t.key);
    notices[Symbol.dispose]();
    windows.show("c2");

    Assert.areEqual(JSON.stringify([["c1", "Alice's reply failed", "Offline"], ["c2", "A reply failed", null]]), JSON.stringify(replaced));
    Assert.areEqual(JSON.stringify(["teamrun.replyFailed", "A reply failed", null]),
      JSON.stringify([context.notifications[0]?.post.kind.text, context.notifications[0]?.post.title, context.notifications[0]?.post.text]));
    Assert.areEqual("c2", afterDelete.join(","));
    Assert.areEqual(0, context.shownNotices().length);
    Assert.areEqual(0, windows.listeners.size);
  }

  @TestMethod
  public writesALimitsResetInThePersonsFormat(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    const reset = new Date(new Date(ReplyFailureNoticesTests.time).setHours(18, 0, 0, 0)).toISOString();
    const failed = ReplyFailureNoticesTests.message("m1", "c1", MessageAuthor.Provider, MessageStatus.Failed, "Alice", null)
      .withDetail(new MessageDetail(0, DetailKind.Error, "It resets at 18:00.", { times: [{ start: 10, text: "at 18:00", at: reset }] }, ReplyFailureNoticesTests.time));

    notices.onEvent(new Event(EventName.MessageUpdated, failed.toJson()));

    Assert.areEqual("It resets at 6:00 PM.", context.shownNotices().map(t => t.text).join());
  }

  @TestMethod
  public postsOneNoticeForEveryReplyThatStopsForTheSameFullAccountsUntilTheFirstIsBack(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    using notices = new ReplyFailureNotices(context, windows, new WrittenTimes(new DeclaredSettings()));
    const { time, back } = ReplyFailureNoticesTests;
    const later = new Date(Date.parse(back) + 60_000).toISOString();
    const stop = (chatId: string, at: string, names: readonly string[] = ["Monday", "Tuesday"]): void =>
      notices.onEvent(ReplyFailureNoticesTests.stopped(chatId, at, ReplyFailureNoticesTests.full(names)));

    ["c1", "c2", "c3"].forEach(t => stop(t, time));
    stop("c4", time, ["Work"]);
    const posted = context.shownNotices().map(t => [t.key, t.title, t.text]);
    windows.show("c2");
    stop("c5", time);
    const afterShown = context.shownNotices().map(t => t.key);
    stop("c6", later);
    const afterBack = context.shownNotices().map(t => t.key);

    Assert.areEqual(JSON.stringify([["id-Monday, id-Tuesday", "Monday and Tuesday are full.", "The first one is back at 6:00 PM."],
      ["id-Work", "Work is full.", "It is back at 6:00 PM."]]), JSON.stringify(posted));
    Assert.areEqual("id-Work", afterShown.join("|"));
    Assert.areEqual("id-Work|id-Monday, id-Tuesday", afterBack.join("|"));
    Assert.areEqual(3, context.notifications.length);
  }

  @TestMethod
  public sharesOneNoticeByWhichAccountsAreFullAndNotByTheirOrderOrTheTitle(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    const stop = (chatId: string, names: readonly string[], kind: string | null): void =>
      notices.onEvent(ReplyFailureNoticesTests.stopped(chatId, ReplyFailureNoticesTests.time, ReplyFailureNoticesTests.full(names, kind)));

    stop("c1", ["Work", "Spare"], null);
    stop("c2", ["Spare", "Work"], null);
    const sameSet = context.notifications.length;
    stop("c3", ["Monday", "Tuesday"], "Claude Code");
    stop("c4", ["Monday", "Friday"], "Claude Code");

    Assert.areEqual(1, sameSet);
    Assert.areEqual("Work and Spare are full.|All Claude Code accounts are full.|All Claude Code accounts are full.",
      context.shownNotices().map(t => t.title).join("|"));
  }

  @TestMethod
  public keepsAChatOfAnEarlierLimitOutOfTheNoticeOfTheNextOne(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    using notices = new ReplyFailureNotices(context, windows, new WrittenTimes(new DeclaredSettings()));
    const { time, back } = ReplyFailureNoticesTests;
    const nextBack = new Date(Date.parse(back) + 5 * 3_600_000).toISOString();

    notices.onEvent(ReplyFailureNoticesTests.stopped("c1", time, ReplyFailureNoticesTests.full(["Monday"])));
    notices.onEvent(ReplyFailureNoticesTests.stopped("c2", back, ReplyFailureNoticesTests.full(["Monday"], null, nextBack)));
    windows.show("c1");
    const afterOld = context.shownNotices().length;
    windows.show("c2");

    Assert.areEqual("1,0", [afterOld, context.shownNotices().length].join(","));
  }

  @TestMethod
  public opensAChatThatIsStillThereOnceTheOneTheSharedNoticeOpenedIsDeletedAndGoesWithTheLast(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    const stop = (chatId: string): void =>
      notices.onEvent(ReplyFailureNoticesTests.stopped(chatId, ReplyFailureNoticesTests.time, ReplyFailureNoticesTests.full(["Monday"])));
    const opened: string[] = [];
    ["c1", "c2", "c3"].forEach(t => stop(t));

    for (const chatId of ["c4", "c2", "c1", "c3"]) {
      notices.onEvent(new Event(EventName.ChatDeleted, new ChatIdParams(chatId).toJson()));
      opened.push(context.shownNotices().map(t => JSON.stringify(t.open?.toJson())).join());
    }
    const posts = context.notifications.length;
    stop("c5");

    const open = (chatId: string): string => JSON.stringify(new CommandRun(QualifiedName.parse("teamrun.openChat"), { chatId }).toJson());
    Assert.areEqual([open("c1"), open("c1"), open("c3"), ""].join("|"), opened.join("|"));
    Assert.areEqual("1,2,1", [posts, context.notifications.length, context.shownNotices().length].join(","));
  }

  @TestMethod
  public joinsANoticeWithoutAResetWhileItIsThereAndPostsAnotherOnceItIsGone(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const windows = new ShownWindows();
    using notices = new ReplyFailureNotices(context, windows, new WrittenTimes(new DeclaredSettings()));
    const { time, back } = ReplyFailureNoticesTests;
    const stop = (chatId: string, resetsAt: string | null = null): void =>
      notices.onEvent(ReplyFailureNoticesTests.stopped(chatId, time, ReplyFailureNoticesTests.full(["Monday", "Tuesday"], null, resetsAt)));
    const seen = (): string => `${context.notifications.length} ${context.shownNotices().map(t => String(t.text)).join()}`;
    const steps: string[] = [];

    ["c1", "c2"].forEach(t => stop(t));
    steps.push(seen());
    windows.show("c2");
    stop("c3");
    steps.push(seen());
    for (const notice of context.notifications)
      notice.isShown = false;
    stop("c4");
    steps.push(seen());
    stop("c5", back);
    stop("c6");
    steps.push(seen());

    Assert.areEqual("1 null|2 null|3 null|3 The first one is back at 6:00 PM.", steps.join("|"));
  }

  @TestMethod
  public postsTheSharedNoticeAtTheNextStopWhenDesktopRefusedTheFirst(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    const stop = (chatId: string): void =>
      notices.onEvent(ReplyFailureNoticesTests.stopped(chatId, ReplyFailureNoticesTests.time, ReplyFailureNoticesTests.full(["Monday"])));

    context.notificationFailure = new TypeError("refused");
    stop("c1");
    context.notificationFailure = null;
    stop("c2");

    Assert.areEqual(Resources.formatNoticeNotPosted("teamrun.replyFailed", "TypeError"), context.lines.join("\n"));
    Assert.areEqual("Monday is full.", context.shownNotices().map(t => t.title).join());
  }

  @TestMethod
  public dismissesTheSharedNoticesOnDisposal(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));

    notices.onEvent(ReplyFailureNoticesTests.stopped("c1", ReplyFailureNoticesTests.time, ReplyFailureNoticesTests.full(["Monday"])));
    notices[Symbol.dispose]();

    Assert.areEqual("1,0", [context.notifications.length, context.shownNotices().length].join(","));
  }

  @TestMethod
  public postsNothingForAReplyThatMovedToAnotherAccount(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));

    notices.onEvent(ReplyFailureNoticesTests.updated("m1", "c1", MessageAuthor.Provider, MessageStatus.Moved, "Alice", null));

    Assert.areEqual(0, context.notifications.length);
  }

  @TestMethod
  public logsANoticeDesktopCoreRefusesByItsKindAndGoesOn(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    context.notificationFailure = new TypeError("refused");

    notices.onEvent(ReplyFailureNoticesTests.updated("m1", "c1", MessageAuthor.Provider, MessageStatus.Failed, null, null));

    Assert.areEqual(Resources.formatNoticeNotPosted("teamrun.replyFailed", "TypeError"), context.lines.join("\n"));
    Assert.areEqual(0, context.notifications.length);
  }

  private static full(names: readonly string[], kind: string | null = null, resetsAt: string | null = ReplyFailureNoticesTests.back): FullAccounts {
    return FullAccounts.of(new Map(names.map(t => [`id-${t}`, t])), kind, resetsAt, new Date(ReplyFailureNoticesTests.time));
  }

  private static stopped(chatId: string, at: string, full: FullAccounts): Event {
    const failed = ReplyFailureNoticesTests.message(`m-${chatId}`, chatId, MessageAuthor.Provider, MessageStatus.Failed, "Alice", null);
    return new Event(EventName.MessageUpdated, failed.withDetail(new MessageDetail(0, DetailKind.Error, "Stopped.", { accountsFull: full.toJson() }, at)).toJson());
  }

  private static updated(id: string, chatId: string, author: MessageAuthor, status: MessageStatus, teammateName: string | null,
    error: string | null): Event {
    return new Event(EventName.MessageUpdated, ReplyFailureNoticesTests.message(id, chatId, author, status, teammateName, error).toJson());
  }

  private static message(id: string, chatId: string, author: MessageAuthor, status: MessageStatus, teammateName: string | null,
    error: string | null): Message {
    const time = ReplyFailureNoticesTests.time;
    const details = Object.isNull(error) ? [] : [new MessageDetail(0, DetailKind.Text, "Working", null, time),
      new MessageDetail(1, DetailKind.Error, error, null, time)];
    const isUser = author === MessageAuthor.User;
    const provenance = isUser ? null : new Provenance("a1", new RequestedSettings("codex", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(id, chatId, 1, author, isUser ? null : "m0", status, details, provenance, time, isUser ? null : time, time, [],
      Object.isNull(teammateName) ? null : teammateName.toLowerCase(), teammateName);
  }
}
