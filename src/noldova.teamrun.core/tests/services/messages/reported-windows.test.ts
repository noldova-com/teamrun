/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReportedWindows, Resources, StepPace } from "@noldova/teamrun.core";
import { ContextUsage, Message, MessageAuthor, MessageStatus, ObservedSettings, Provenance, ReplyUsage, RequestedSettings } from "@noldova/teamrun.protocol";

import { BoundedWait } from "../../fixtures/bounded-wait.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { OpenReply } from "../../fixtures/open-reply.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class ReportedWindowsTests {
  @TestMethod
  public async readsOnlyTheLastSavedMessagesHoweverManyThereAreAndNoneTheNextTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const provider = await host.createProviderAsync();
    await ReportedWindowsTests.saveAsync(host, 3 * Resources.windowStepMessages, "often", 100);
    await host.context.messageShortening.whenEndedAsync();
    const windows = new ReportedWindows(host.context.messageTable);
    using trap = new StatementTrap(host.context.database.connection);

    const first = await windows.findAsync("fake", "often");
    const reads = trap.statements.length;
    const second = await windows.findAsync("fake", "often");

    Assert.areEqual("100,1,100,1", [first, reads, second, trap.statements.length].join());
    Assert.areEqual(100, await host.messages.findWindowTokensAsync(provider.id, "often"));
    Assert.isNull(await host.messages.findWindowTokensAsync("none", "often"));
  }

  @TestMethod
  public async readsEveryMessageOnceForAModelThatNeverReportedAWindowAndLetsOtherWorkRunBetweenTheSteps(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ReportedWindowsTests.saveAsync(host, 3 * Resources.windowStepMessages, "often", 100);
    await host.context.messageShortening.whenEndedAsync();
    const windows = new ReportedWindows(host.context.messageTable);
    using trap = new StatementTrap(host.context.database.connection);
    const seen: number[] = [];
    let isEnded = false;

    const looking = BoundedWait.endAsync(Promise.all([windows.findAsync("fake", "never"), windows.findAsync("fake", "never")])).finally(() => {
      isEnded = true;
    });
    while (!isEnded) {
      if (seen.at(-1) !== trap.statements.length)
        seen.push(trap.statements.length);
      await StepPace.yieldAsync();
    }
    const found = await looking;
    const again = await windows.findAsync("fake", "never");

    Assert.areEqual("null,null,null", [...found, again].map(t => String(t)).join());
    Assert.areEqual(4, trap.count(Resources.selectReportedWindows));
    Assert.isTrue([1, 2, 3].every(t => seen.includes(t)), seen.join());
  }

  @TestMethod
  public async findsTheWindowOfTheReplyThatEndedLastOnTheSameKindAndModel(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const replies: readonly Message[] = [
      ReportedWindowsTests.reply(chat.id, 1, "fake", "small", 10, "2026-01-01"), ReportedWindowsTests.reply(chat.id, 2, "fake", "small", 30, "2026-01-03"),
      ReportedWindowsTests.reply(chat.id, 3, "fake", "small", 20, "2026-01-02"), ReportedWindowsTests.reply(chat.id, 4, "fake", null, 40, "2026-01-04"),
      ReportedWindowsTests.reply(chat.id, 5, "other", "small", 50, "2026-01-05"), ReportedWindowsTests.reply(chat.id, 6, "fake", "small", null, "2026-01-06")];
    for (const reply of replies)
      await host.messages.insertAsync(reply);

    for (const windows of [host.context.messageTable.windows, new ReportedWindows(host.context.messageTable)])
      Assert.areEqual("30,40,50,null", [await windows.findAsync("fake", "small"), await windows.findAsync("fake", null), await windows.findAsync("other", "small"),
        await windows.findAsync("other", null)].map(t => String(t)).join());
  }

  @TestMethod
  public async findsAModelsOwnWindowOnlyFromAReplyThatBeganASessionWithNoneChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const provider = await host.createProviderAsync();
    const replies: readonly Message[] = [
      ReportedWindowsTests.reply(chat.id, 1, "fake", "small", 10, "2026-01-01"), ReportedWindowsTests.reply(chat.id, 2, "fake", "small", 20, "2026-01-02", 20),
      ReportedWindowsTests.reply(chat.id, 3, "fake", "small", 30, "2026-01-03", null, true), ReportedWindowsTests.reply(chat.id, 4, "fake", "chosen", 40, "2026-01-04", 40)];
    for (const reply of replies)
      await host.messages.insertAsync(reply);

    for (const windows of [host.context.messageTable.windows, new ReportedWindows(host.context.messageTable)])
      Assert.areEqual("10,30,null,40", [await windows.findOwnAsync("fake", "small"), await windows.findAsync("fake", "small"), await windows.findOwnAsync("fake", "chosen"),
        await windows.findAsync("fake", "chosen")].map(t => String(t)).join());
    Assert.areEqual("10,null", [await host.messages.findOwnWindowTokensAsync(provider.id, "small"), await host.messages.findOwnWindowTokensAsync("none", "small")]
      .map(t => String(t)).join());
  }

  @TestMethod
  public async bringsTheWindowOfEachReplySavedAfterTheFirstLookAlsoOfOneThatStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reply = await OpenReply.createAsync(host);
    const windows = host.context.messageTable.windows;
    const found = [await windows.findAsync("fake", null)];
    Assert.isNotNull(reply.provenance);

    await host.messages.updateStreamedAsync(reply.withProvenance(reply.provenance.withUsage(ReportedWindowsTests.usage(300))));
    found.push(await windows.findAsync("fake", null));
    await host.messages.insertAsync(ReportedWindowsTests.reply(reply.chatId, 2, "fake", null, 400, "2026-01-01"));
    found.push(await windows.findAsync("fake", null));

    Assert.areEqual("null,300,400", found.map(t => String(t)).join());
  }

  @TestMethod
  public async passesAMessageItCannotReadAndTakesAReplyWithoutAnEndTime(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ReportedWindowsTests.saveAsync(host, 4, "often", 100);
    const changes: readonly string[] = ["'{'", "json_set(json, '$.provenance.usage.context.windowTokens', 'many')", "json_set(json, '$.endedAt', 5)"];
    for (const [index, change] of changes.entries())
      await host.context.database.connection.executeAsync(new SqlQuery(`UPDATE messages SET json = ${change} WHERE id = ?`, [`reply-${4 - index}`]));
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messages WHERE id = ?", ["reply-1"]));

    Assert.areEqual(100, await new ReportedWindows(host.context.messageTable).findAsync("fake", "often"));
  }

  @TestMethod
  public async readsAgainAfterAReadThatFailed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ReportedWindowsTests.saveAsync(host, 1, "often", 100);
    await host.context.messageShortening.whenEndedAsync();
    const windows = new ReportedWindows(host.context.messageTable);
    {
      using _ = new StatementTrap(host.context.database.connection, () => new SqlQuery("SELECT nothing FROM nowhere"));
      await Assert.throwsAsync(() => windows.findAsync("fake", "often"), Error);
    }

    Assert.areEqual(100, await windows.findAsync("fake", "often"));
  }

  private static async saveAsync(host: CoreHost, count: number, model: string, tokens: number): Promise<void> {
    const chat = await host.createChatAsync();
    for (let sequence = 1; sequence <= count; sequence++)
      await host.messages.insertAsync(ReportedWindowsTests.reply(chat.id, sequence, "fake", model, tokens, "2026-01-01"));
  }

  private static usage(windowTokens: number): ReplyUsage {
    return new ReplyUsage(10, 10, null, new ContextUsage(5, windowTokens, null));
  }

  private static reply(chatId: string, sequence: number, kind: string, model: string | null, windowTokens: number | null, endedAt: string,
    chosen: number | null = null, isResumed: boolean = false): Message {
    const requested = new RequestedSettings(kind, model, null, null, null, false, chosen);
    const provenance = new Provenance(null, requested, new ObservedSettings(null, null, null, null), isResumed ? "session" : null, isResumed, null, null,
      Object.isNull(windowTokens) ? null : ReportedWindowsTests.usage(windowTokens));
    return new Message(`reply-${sequence}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance, "t", "t", endedAt);
  }
}
