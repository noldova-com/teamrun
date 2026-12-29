/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { HeldRepliesMigration, MigrationCatalog, Resources } from "@noldova/teamrun.core";
import { ChatPosition, DetailKind, Message, MessageAuthor, MessageDetail, MessageListParams, MessageStatus, ObservedSettings, Provenance,
  ReadingPositionSaveParams, RequestedSettings } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class HeldRepliesMigrationTests {
  @TestMethod
  public async movesAReplyThatWaitedForABackgroundTasksReplyBelowItAndTheMessagesItTookIn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, plain] = [await host.createChatAsync(), await host.createChatAsync()];
    const rows = [HeldRepliesMigrationTests.asked("q", 0, null), HeldRepliesMigrationTests.reply("held", 1, "q", false, 5, 7),
      HeldRepliesMigrationTests.reply("woken", 2, "q", true, 1, 3), HeldRepliesMigrationTests.asked("one", 3, "woken"),
      HeldRepliesMigrationTests.asked("two", 4, "woken"),
      HeldRepliesMigrationTests.reply("again", 5, "q", true, 3, 4), HeldRepliesMigrationTests.asked("three", 6, "held"),
      HeldRepliesMigrationTests.reply("later", 7, "q", true, 8, 9)];
    const right = [HeldRepliesMigrationTests.asked("q", 0, null), HeldRepliesMigrationTests.reply("worked", 1, "q", false, 1, 7),
      HeldRepliesMigrationTests.reply("woken", 2, "q", true, 2, 3), HeldRepliesMigrationTests.asked("one", 3, "worked"),
      HeldRepliesMigrationTests.reply("silent", 4, "q", false, null, 9), HeldRepliesMigrationTests.reply("last", 5, "one", false, 7, 8)];
    for (const [id, list] of [[chat.id, rows], [plain.id, right]] as const)
      for (const row of list)
        await host.messages.insertAsync(row(id));
    await host.readingPositions.saveAsync(new ReadingPositionSaveParams([new ChatPosition(chat.id, `${chat.id} held`, 1, 0)]));

    await host.context.database.connection.executeAsync(new SqlQuery(Resources.insertPersonFlag, ["f1", chat.id, `${chat.id} two`,
      JSON.stringify({ messageId: `${chat.id} two`, messageSequence: 4 })]));

    const moved: string[] = [];
    for (let run = 0; run < 2; run++) {
      await host.context.database.connection.runInTransactionAsync(async t => {
        for (const statement of Resources.moveHeldReplies)
          await t.executeAsync(new SqlQuery(statement));
      });
      moved.push(await HeldRepliesMigrationTests.placesAsync(host, chat.id), await HeldRepliesMigrationTests.placesAsync(host, plain.id));
    }
    const [flag] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT json_extract(json, '$.messageSequence') AS place FROM personFlags"));

    Assert.areEqual("20261228230000_HeldReplies", new HeldRepliesMigration().id);
    Assert.isTrue(MigrationCatalog.all.some(t => t instanceof HeldRepliesMigration));
    Assert.areEqual("0 q,1 woken,2 one,3 two,4 again,5 held,6 three,7 later", moved[0]);
    Assert.areEqual("0 q,1 worked,2 woken,3 one,4 silent,5 last", moved[1]);
    Assert.areEqual(moved.slice(0, 2).join("|"), moved.slice(2).join("|"));
    Assert.areEqual(3, flag?.readInteger("place"));
    Assert.areEqual(5, (await host.readingPositions.listAsync()).find(t => t.chatId === chat.id)?.sequence);
  }

  @TestMethod
  @TestData(MessageStatus.Cancelled, MessageStatus.Completed, true)
  @TestData(MessageStatus.Completed, MessageStatus.Failed, true)
  @TestData(MessageStatus.Interrupted, MessageStatus.Moved, true)
  @TestData(MessageStatus.Running, MessageStatus.Completed, false)
  @TestData(MessageStatus.Completed, MessageStatus.Running, false)
  public async movesAReplyThatWaitedHoweverItAndTheOtherOneEnded(held: MessageStatus, woken: MessageStatus, isMoved: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const { asked, reply } = HeldRepliesMigrationTests;
    for (const row of [asked("q", 0, null), reply("held", 1, "q", false, 5, 7, held), reply("woken", 2, "q", true, 1, 3, woken), asked("one", 3, "woken"),
      asked("two", 4, "held")])
      await host.messages.insertAsync(row(chat.id));

    await host.context.database.connection.runInTransactionAsync(async t => {
      for (const statement of Resources.moveHeldReplies)
        await t.executeAsync(new SqlQuery(statement));
    });
    const rows = await host.messages.listAsync(new MessageListParams(chat.id, null));

    Assert.areEqual(isMoved ? "0 q,1 woken,2 one,3 held,4 two" : "0 q,1 held,2 woken,3 one,4 two", await HeldRepliesMigrationTests.placesAsync(host, chat.id));
    Assert.areEqual(`held ${held}|npm test ended,woken ${woken}`, rows.filter(t => t.author === MessageAuthor.Provider)
      .toSorted((t, u) => t.id < u.id ? -1 : 1).map(t => `${t.details.map(u => u.text).join()} ${t.status}`).join("|"));
  }

  private static asked(name: string, sequence: number, into: string | null): (chatId: string) => Message {
    return chatId => new Message(`${chatId} ${name}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, name, Object.isNull(into) ? null : { steeredInto: `${chatId} ${into}` }, HeldRepliesMigrationTests.at(0))], null,
      HeldRepliesMigrationTests.at(0), null, HeldRepliesMigrationTests.at(0));
  }

  private static reply(name: string, sequence: number, answers: string, isWoken: boolean, begun: number | null, ended: number,
    status: MessageStatus = MessageStatus.Completed): (chatId: string) => Message {
    const note = new MessageDetail(0, DetailKind.Note, "npm test ended", null, HeldRepliesMigrationTests.at(0));
    const steps = Object.isNull(begun) ? [] : [new MessageDetail(isWoken ? 1 : 0, DetailKind.Text, name, null, HeldRepliesMigrationTests.at(begun))];
    return chatId => new Message(`${chatId} ${name}`, chatId, sequence, MessageAuthor.Provider, `${chatId} ${answers}`, status,
      isWoken ? [note, ...steps] : steps,
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      HeldRepliesMigrationTests.at(0), HeldRepliesMigrationTests.at(0),
      status === MessageStatus.Running ? null : HeldRepliesMigrationTests.at(ended), [], "tm-ada", "Ada");
  }

  private static at(second: number): string {
    return `2026-12-28T00:00:0${second}.000Z`;
  }

  private static async placesAsync(host: CoreHost, chatId: string): Promise<string> {
    const records = await host.context.database.connection.queryAsync(new SqlQuery("SELECT m.id, m.sequence, f.sequence AS factPlace, "
      + "json_extract(m.json, '$.sequence') AS jsonPlace FROM messages m JOIN messageFacts f ON f.messageId = m.id WHERE m.chatId = ? ORDER BY m.sequence", [chatId]));
    return records.map(t => {
      const places = new Set(["sequence", "factPlace", "jsonPlace"].map(u => t.readInteger(u)));
      return `${[...places].join("/")} ${t.readString("id").split(" ").at(-1)}`;
    }).join();
  }
}
