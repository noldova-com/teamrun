/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageFacts } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, type MessageDetail, MessageStatus, ReplyUsage, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { StoredFacts } from "../../fixtures/stored-facts.fixture.js";
import { ToldReplies } from "../../fixtures/told-replies.fixture.js";

@TestClass
export class MessageFactsTests {
  @TestMethod
  public tellsWhatTheListsAskOfAMessage(): void {
    const lines = ToldReplies.all("c").map(t => MessageFactsTests.lineOf(t));

    Assert.areEqual(["s0 null null 0,0,1,0,0,0,0 Look at this", "r1 tm-ada 2026-12-21T00:00:01.000Z 1,1,0,1,1,0,1 All done",
      "r2 tm-ada null 0,1,0,0,0,0,1 All done Then more", "r3 null null 0,0,0,0,1,1,1 null", "r4 tm-ada 2026-12-21T00:00:04.000Z 1,0,0,0,0,0,0 null",
      "r5 tm-ada 2026-12-21T00:00:05.000Z 1,0,0,0,0,0,0 null", "r6 tm-ada 2026-12-21T00:00:06.000Z 1,0,0,0,0,0,0 null"].join("\n"), lines.join("\n"));
    Assert.areEqual("r7 null null 0,0,0,0,0,0,0 null", MessageFactsTests.lineOf(ToldReplies.reply("c", 7, MessageStatus.Running, [ToldReplies.answer])));
  }

  @TestMethod
  public async saysWhatTheStoredJsonSaysAfterEachKindOfWrite(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const other = await host.createChatAsync();
    const { answer, plan, working, worked, changed } = ToldReplies;
    for (const message of ToldReplies.all(chat.id))
      await host.messages.insertAsync(message);
    await MessageFactsTests.checkAsync(host, 7);

    await host.messages.insertAsync(ToldReplies.reply(chat.id, 7, MessageStatus.Running, [answer]));
    for (const details of [[answer], [answer, plan], [answer, plan, working], [answer, plan, worked], [answer, plan, worked, changed]]) {
      await host.messages.updateAsync(ToldReplies.reply(chat.id, 7, MessageStatus.Running, details));
      await host.messages.findAsync("r7");
      await MessageFactsTests.checkAsync(host, 8);
    }
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 7, MessageStatus.Completed, [answer, plan, worked, changed], new ReplyUsage(1, 2, null, null)));
    await MessageFactsTests.checkAsync(host, 8);
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [answer]));
    await MessageFactsTests.checkAsync(host, 8);
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 2, MessageStatus.Running, [answer, working]));
    await MessageFactsTests.checkAsync(host, 8);

    await host.chats.removeFromAsync(chat.id, 5);
    await MessageFactsTests.checkAsync(host, 5);
    await host.messages.insertAsync(new Message("o1", other.id, 0, MessageAuthor.User, null, MessageStatus.Completed, [answer], null, "t", null, "t"));
    await host.context.database.connection.runInTransactionAsync(t => host.context.messageTable.deleteByChatAsync(chat.id, t));
    await MessageFactsTests.checkAsync(host, 1);
  }

  @TestMethod
  public async savesNoFactsOfAMessageThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();

    const isFound = await host.messages.updateFoundAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [ToldReplies.answer]));

    Assert.isFalse(isFound);
    await MessageFactsTests.checkAsync(host, 0);
  }

  @TestMethod
  public async leavesTheSearchIndexAloneWhenTheTextIsTheSame(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const { answer, plan } = ToldReplies;
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [answer]));
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 2, MessageStatus.Completed, []));
    const before = await MessageFactsTests.readIndexAsync(host);

    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [answer, plan]));
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 2, MessageStatus.Completed, [plan]));
    const same = await MessageFactsTests.readIndexAsync(host);
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [ToldReplies.step(0, DetailKind.Text, null, "Another end"), plan]));
    const changed = await MessageFactsTests.readIndexAsync(host);

    Assert.areEqual(before, same);
    Assert.areNotEqual(before, changed);
    await MessageFactsTests.checkAsync(host, 2);
  }

  @TestMethod
  public async writesTheFactsOfARunningReplyOnlyWhenAStepChangesThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    const { answer, plan } = ToldReplies;
    const second = ToldReplies.step(1, DetailKind.Text, null, "Then more");
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, []));
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, [answer]));
    await connection.executeAsync(new SqlQuery("UPDATE messageFacts SET hasWrites = 1"));
    const marked = await StoredFacts.readSavedAsync(connection);

    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, [answer, second]));
    const same = await StoredFacts.readSavedAsync(connection);
    await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, [answer, second, plan]));
    const changed = await StoredFacts.readSavedAsync(connection);

    Assert.areEqual(marked, same);
    Assert.areNotEqual(marked, changed);
    await host.messages.findAsync("r1");
    await MessageFactsTests.checkAsync(host, 1);
  }

  @TestMethod
  public async savesTheFoldersARunningReplysStepsWroteInAsTheyChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    const { answer, listed } = ToldReplies;
    const wrote = (...files: readonly string[]): MessageDetail =>
      ToldReplies.step(1, DetailKind.FileChange, { changes: files.map(t => ({ path: t, kind: "update", diff: null })) });
    const unread = ToldReplies.step(2, DetailKind.Note, { [ProtocolResources.storedJsonField]: "{}" });
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, []));
    const saved: string[] = [];

    for (const details of [[answer], [answer, wrote("api/a.ts")], [answer, wrote("api/a.ts", "web/b.ts")], [answer, wrote("web/b.ts", "api/a.ts")],
      [answer, wrote("web/b.ts", "api/a.ts"), listed]]) {
      await host.messages.updateAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Running, details));
      saved.push(await StoredFacts.readFoldersAsync(connection));
    }
    const facts = [[unread, wrote("a/b.ts")], [answer]].map(t => new MessageFacts(ToldReplies.reply(chat.id, 2, MessageStatus.Completed, t)));

    Assert.areEqual(["r1 -", "r1 [\"api\"]", "r1 [\"api\",\"web\"]", "r1 [\"web\",\"api\"]", "r1 [\"web\",\"api\"]"].join("|"), saved.join("|"));
    Assert.areEqual("1:null,0:null", facts.map(t => `${t.hasWrites}:${t.writtenFolders}`).join());
  }

  @TestMethod
  public async replacesAnEntryAnotherMessageLeftInTheSearchIndex(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO messageText (rowid, text) VALUES (1, 'a stale entry'), (2, 'a stale entry')"));

    await host.messages.insertAsync(ToldReplies.reply(chat.id, 1, MessageStatus.Completed, [ToldReplies.answer]));
    await host.messages.insertAsync(ToldReplies.reply(chat.id, 2, MessageStatus.Running, [ToldReplies.answer]));

    await MessageFactsTests.checkAsync(host, 2);
  }

  private static async checkAsync(host: CoreHost, count: number): Promise<void> {
    const connection = host.context.database.connection;
    Assert.areEqual(await StoredFacts.readToldByJsonAsync(connection), await StoredFacts.readSavedAsync(connection));
    Assert.areEqual(count, await StoredFacts.countAsync(connection));
  }

  private static async readIndexAsync(host: CoreHost): Promise<string> {
    return (await host.context.database.connection.queryAsync(new SqlQuery("SELECT id || ' ' || hex(block) AS line FROM messageText_data ORDER BY id")))
      .map(t => t.readString("line")).join("\n");
  }

  private static lineOf(message: Message): string {
    const facts = new MessageFacts(message);
    return `${facts.messageId} ${facts.teammateId} ${facts.endedAt} ${facts.values.slice(5, 12).join()} ${facts.text}`;
  }
}
