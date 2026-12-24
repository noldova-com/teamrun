/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessagePageParams, MessageStatus, ObservedSettings, Provenance,
  type ReplyPage, ReplyPanel, RequestedSettings } from "@noldova/teamrun.protocol";
import { Resources } from "@noldova/teamrun.core";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { DamagedPages } from "../../fixtures/damaged-pages.fixture.js";
import { StatementTrap } from "../../fixtures/statement-trap.fixture.js";

@TestClass
export class DamagedReplyPagesTests {
  @TestMethod
  @TestData(null, null, 10, "5,4,3,1,0 false false true")
  @TestData(null, null, 3, "5,4,3 true false true")
  @TestData(null, null, 2, "5,4 true false false")
  @TestData(3, null, 10, "1,0 false true true")
  @TestData(null, 1, 10, "5,4,3 true false true")
  @TestData(null, 1, 1, "3 true true true")
  public async listsEveryReplyItCanReadAndSaysThatOneIsMissing(before: number | null, after: number | null, limit: number, expected: string): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedReplyPagesTests.addAsync(host, chatId, 6, () => DetailKind.Command);
    await DamagedPages.breakAsync(host, "messages", "text 2 ");

    const page = await host.messages.replyPageAsync(new MessagePageParams(chatId, before, after, limit), ReplyPanel.Activity);

    Assert.areEqual(expected, DamagedReplyPagesTests.shownIn(page));
  }

  @TestMethod
  public async listsTheChangesWhenTheReplyThatMayHaveRunACommandCannotBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedReplyPagesTests.addAsync(host, chatId, 4, t => t === 0 ? DetailKind.Command : DetailKind.FileChange);
    const readAsync = (): Promise<ReplyPage> => host.messages.replyPageAsync(new MessagePageParams(chatId, null, null, 2), ReplyPanel.Changes);
    const whole = await readAsync();
    await DamagedPages.breakAsync(host, "messages", "text 0 ");

    const page = await readAsync();

    Assert.areEqual("3,2 true false false true", `${DamagedReplyPagesTests.shownIn(whole)} ${whole.ranCommands}`);
    Assert.areEqual("3,2 true false true false", `${DamagedReplyPagesTests.shownIn(page)} ${page.ranCommands}`);
  }

  @TestMethod
  public async saysThatRepliesAreMissingWhenNoneCanBeRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedReplyPagesTests.addAsync(host, chatId, 3, () => DetailKind.Command);
    const damaged = [Resources.formatReplyPageQuery(ReplyPanel.Activity, false), Resources.formatReplyPlacesQuery(false)];
    using _ = new StatementTrap(host.context.database.connection, t => {
      if (damaged.includes(t.text))
        throw Object.assign(new Error("database disk image is malformed"), { errcode: 267 });
      return t;
    });

    const page = await host.messages.replyPageAsync(new MessagePageParams(chatId, null, null, 10), ReplyPanel.Activity);

    Assert.areEqual(" false false true", DamagedReplyPagesTests.shownIn(page));
  }

  @TestMethod
  public async leavesTheDamageToACallerWithItsOwnTransaction(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    await DamagedReplyPagesTests.addAsync(host, chatId, 3, () => DetailKind.Command);
    await DamagedPages.breakAsync(host, "messages", "text 1 ");

    await Assert.throwsAsync(() => host.context.database.connection.runInTransactionAsync(t =>
      host.messages.replyPageAsync(new MessagePageParams(chatId, null, null, 10), ReplyPanel.Activity, t)), Error);
  }

  private static async addAsync(host: CoreHost, chatId: string, count: number, kindOf: (sequence: number) => DetailKind): Promise<void> {
    for (let sequence = 0; sequence < count; sequence++) {
      const text = `text ${String(sequence)} `.padEnd(2_500, "x");
      const detail = new MessageDetail(0, kindOf(sequence), text, { source: "workingTree", changes: [{ path: "a.ts", diff: "-old\n+new" }] }, "t");
      await host.messages.insertAsync(new Message(`m${String(sequence)}`, chatId, sequence, MessageAuthor.Provider, null, MessageStatus.Completed, [detail],
        new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false), "t", "t", "t"));
    }
  }

  private static shownIn(page: ReplyPage): string {
    return `${page.replies.map(t => t.preview.sequence).join()} ${page.hasEarlier} ${page.hasLater} ${page.hasUnreadable}`;
  }
}
