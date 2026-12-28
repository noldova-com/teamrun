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
    const back = new Date(new Date(ReplyFailureNoticesTests.time).setHours(18, 0, 0, 0)).toISOString();
    const later = new Date(Date.parse(back) + 60_000).toISOString();
    const stop = (chatId: string, at: string, names: readonly string[] = ["Monday", "Tuesday"]): void => notices.onEvent(
      ReplyFailureNoticesTests.stopped(chatId, at, FullAccounts.of(names, null, back, new Date(ReplyFailureNoticesTests.time))));

    ["c1", "c2", "c3"].forEach(t => stop(t, ReplyFailureNoticesTests.time));
    stop("c4", ReplyFailureNoticesTests.time, ["Work"]);
    const posted = context.shownNotices().map(t => [t.key, t.title, t.text]);
    windows.show("c2");
    stop("c5", ReplyFailureNoticesTests.time);
    const afterShown = context.shownNotices().map(t => t.key);
    stop("c6", later);
    const afterBack = context.shownNotices().map(t => t.key);

    const both = "Monday and Tuesday are full.";
    Assert.areEqual(JSON.stringify([[both, both, "The first one is back at 6:00 PM."], ["Work is full.", "Work is full.", "It is back at 6:00 PM."]]), JSON.stringify(posted));
    Assert.areEqual("Work is full.", afterShown.join("|"));
    Assert.areEqual(["Work is full.", both].join("|"), afterBack.join("|"));
    Assert.areEqual(3, context.notifications.length);
  }

  @TestMethod
  public keepsTheSharedNoticeUntilTheLastOfItsChatsIsDeletedAndReplacesItWhileNoProviderSaysWhenItIsBack(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    using notices = new ReplyFailureNotices(context, new ShownWindows(), new WrittenTimes(new DeclaredSettings()));
    const full = FullAccounts.of(["Monday", "Tuesday"], "Claude Code", null, new Date(ReplyFailureNoticesTests.time));

    ["c1", "c2"].forEach(t => notices.onEvent(ReplyFailureNoticesTests.stopped(t, ReplyFailureNoticesTests.time, full)));
    const posted = context.shownNotices().map(t => [t.title, t.text]);
    notices.onEvent(new Event(EventName.ChatDeleted, new ChatIdParams("c1").toJson()));
    const kept = context.shownNotices().length;
    notices.onEvent(new Event(EventName.ChatDeleted, new ChatIdParams("c2").toJson()));

    Assert.areEqual(JSON.stringify([["All Claude Code accounts are full.", null]]), JSON.stringify(posted));
    Assert.areEqual("1,0", [kept, context.shownNotices().length].join(","));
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
