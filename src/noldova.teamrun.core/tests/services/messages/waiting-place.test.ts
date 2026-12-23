/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MessageMove, MessageRow, MessagesService, type MovedMessages, ReadingPositionsService, WaitingPlace } from "@noldova/teamrun.core";
import { type Chat, ChatPosition, Message, MessageAuthor, MessageListParams, MessageStatus, ObservedSettings, Provenance, ReadingPositionSaveParams,
  RequestedSettings } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { TestDatabase } from "../../fixtures/test-database.fixture.js";

@TestClass
export class WaitingPlaceTests {
  @TestMethod
  public async givesTheChatsEndAndMovesNothingWhenNothingWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const empty = await WaitingPlaceTests.makeRoomAsync(host, chat, 1);
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Completed, MessageStatus.Cancelled);
    const ended = await WaitingPlaceTests.makeRoomAsync(host, chat, 1);

    Assert.areEqual("0:true:,3:true:", [empty, ended].join());
  }

  @TestMethod
  public async movesEachWaitingReplyWithItsMessageButNotAMessageWhoseOtherReplyStartedOrAReplyThatHandsOff(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Running, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "u3", 3, MessageStatus.Pending, MessageStatus.Pending);
    await host.messages.insertAsync(WaitingPlaceTests.replyOf(chat, "handed", 6, "u0-1", MessageStatus.Pending));
    const room = await WaitingPlaceTests.makeRoomAsync(host, chat, 2);
    const rows = await WaitingPlaceTests.rowsAsync(host, chat);

    Assert.areEqual("2:false:u0-2,u3,u3-1,u3-2,handed", room);
    Assert.areEqual("0:u0,1:u0-1,4:u0-2,5:u3,6:u3-1,7:u3-2,8:handed", rows);
  }

  @TestMethod
  public async putsWhatWaitsBehindWhatEndedAndTheReplyThatStartsRightBeforeIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "u2", 2, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "u4", 4, MessageStatus.Cancelled);
    const room = await WaitingPlaceTests.makeRoomAsync(host, chat, 0, "u2-1");
    const again = await WaitingPlaceTests.makeRoomAsync(host, chat, 0, "u2-1");

    Assert.areEqual("4:false:u4,u4-1,u2,u2-1,u0,u0-1", room);
    Assert.areEqual("4:true:", again);
    Assert.areEqual("0:u4,1:u4-1,2:u2,3:u2-1,4:u0,5:u0-1", await WaitingPlaceTests.rowsAsync(host, chat));
  }

  @TestMethod
  public async movesTheFactsTheReadingPositionAndTheFeedWithAMessageAndLeavesOtherChatsAlone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [chat, other] = [await host.createChatAsync(), await host.createChatAsync()];
    const positions = new ReadingPositionsService(host.context);
    for (const [index, t] of [chat, other].entries())
      await WaitingPlaceTests.askAsync(host, t, `${index}u`, 0, MessageStatus.Pending);
    await positions.saveAsync(new ReadingPositionSaveParams([new ChatPosition(chat.id, "0u-1", 1, 7), new ChatPosition(other.id, "1u-1", 1, 7)]));
    const before = await host.messages.listChangesAsync(0, 100);
    await WaitingPlaceTests.makeRoomAsync(host, chat, 1);
    const changes = await host.messages.listChangesAsync(before.at(-1)?.sequence ?? 0, 100);
    const facts = await host.context.database.connection.queryAsync(new SqlQuery("SELECT messageId, sequence FROM messageFacts ORDER BY messageId"));

    Assert.areEqual("0u:1,0u-1:2,1u:0,1u-1:1", facts.map(t => `${t.readString("messageId")}:${t.readInteger("sequence")}`).join());
    Assert.areEqual("0u-1:2:7,1u-1:1:7", (await positions.listAsync()).map(t => `${t.messageId}:${t.sequence}:${t.distance}`).toSorted().join());
    Assert.areEqual("0u:Update,0u-1:Update", changes.map(t => `${t.entityId}:${t.operation}`).join());
    Assert.areEqual("0:1u,1:1u-1", await WaitingPlaceTests.rowsAsync(host, other));
  }

  @TestMethod
  public async keepsAMovedMessagesPlaceWhenItIsWrittenFromACopyMadeBeforeTheMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Pending);
    const stale = WaitingPlaceTests.replyOf(chat, "u0-1", 1, "u0", MessageStatus.Pending);
    await host.messages.updateAsync(stale);
    await WaitingPlaceTests.makeRoomAsync(host, chat, 1);
    await host.messages.updateAsync(stale.withAwaited());
    const waiting = await host.messages.findAsync(stale.id);
    await host.messages.updateAsync(stale.withStatus(MessageStatus.Cancelled, "t"));
    const ended = await host.messages.findAsync(stale.id);

    Assert.areEqual("2:true:Pending", `${waiting?.sequence}:${waiting?.isAwaited}:${waiting?.status}`);
    Assert.areEqual("2:Cancelled", `${ended?.sequence}:${ended?.status}`);
    Assert.areEqual("1:u0,2:u0-1", await WaitingPlaceTests.rowsAsync(host, chat));
  }

  @TestMethod
  public async keepsTheRowsThroughARestartWhileMessagesWait(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Pending);
    await WaitingPlaceTests.makeRoomAsync(host, chat, 2);
    await WaitingPlaceTests.askAsync(host, chat, "mine", 0, MessageStatus.Running);
    const before = await WaitingPlaceTests.rowsAsync(host, chat);
    await host.engine.reconcileAsync();

    Assert.areEqual("0:mine,1:mine-1,2:u0,3:u0-1", before);
    Assert.areEqual(before, await WaitingPlaceTests.rowsAsync(host, chat));
    Assert.areEqual("Interrupted,Interrupted", (await host.messages.listAsync(new MessageListParams(chat.id, null)))
      .filter(t => t.author === MessageAuthor.Provider).map(t => t.status).join());
    Assert.areEqual("4:true:", await WaitingPlaceTests.makeRoomAsync(host, chat, 1));
  }

  @TestMethod
  public async leavesAReplyThatStartedWhereItIsWhileItIsStillStoredAsPending(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "ada", 0, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "bob", 2, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "waits", 4, MessageStatus.Pending);
    const room = await WaitingPlaceTests.makeRoomAsync(host, chat, 1, null, ["ada-1", "bob-1"]);
    const starting = await WaitingPlaceTests.makeRoomAsync(host, chat, 0, "bob-1", ["ada-1", "bob-1"]);

    Assert.areEqual("4:false:waits,waits-1", room);
    Assert.areEqual("4:false:waits,waits-1", starting);
    Assert.areEqual("0:ada,1:ada-1,2:bob,3:bob-1,4:waits,5:waits-1", await WaitingPlaceTests.rowsAsync(host, chat));
  }

  @TestMethod
  public async leavesAMessageAboveItsStartedReplyWhileItsOtherReplyStillWaits(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "both", 0, MessageStatus.Pending, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "waits", 3, MessageStatus.Pending);
    const room = await WaitingPlaceTests.makeRoomAsync(host, chat, 1, null, ["both-1"]);
    const starting = await WaitingPlaceTests.makeRoomAsync(host, chat, 0, "both-2", ["both-1", "both-2"]);

    Assert.areEqual("2:false:both-2,waits,waits-1", room);
    Assert.areEqual("4:true:", starting);
    Assert.areEqual("0:both,1:both-1,3:both-2,4:waits,5:waits-1", await WaitingPlaceTests.rowsAsync(host, chat));
  }

  @TestMethod
  public async movesNothingWhenTheDiskIsFullAtAnyPointOfTheMove(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    const connection = host.context.database.connection;
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Pending);
    await WaitingPlaceTests.askAsync(host, chat, "u2", 2, MessageStatus.Pending);
    const before = await WaitingPlaceTests.storedAsync(host);
    for (const write of ["UPDATE ON messages WHEN new.sequence = -4", "UPDATE ON messages WHEN new.sequence = 3", "UPDATE ON messageFacts WHEN new.messageId = 'u2'",
      "INSERT ON __changes WHEN new.entityId = 'u2-1'"]) {
      await connection.executeAsync(new SqlQuery(`CREATE TRIGGER refused BEFORE ${write} BEGIN SELECT RAISE(ABORT, 'the disk is full'); END`));
      await Assert.throwsAsync(() => WaitingPlaceTests.makeRoomAsync(host, chat, 1), Error);
      await connection.executeAsync(new SqlQuery("DROP TRIGGER refused"));
      Assert.areEqual(before, await WaitingPlaceTests.storedAsync(host), write);
    }
    await WaitingPlaceTests.makeRoomAsync(host, chat, 1);

    Assert.areEqual("1:u0,2:u0-1,3:u2,4:u2-1", await WaitingPlaceTests.rowsAsync(host, chat));
  }

  @TestMethod
  public async hasEveryRowAtItsOldPlaceAfterAStopInTheMiddleOfTheMoveAndAtItsNewOneAfterAStopBehindIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync();
    await WaitingPlaceTests.askAsync(host, chat, "u0", 0, MessageStatus.Pending);
    await host.context.database.connection.runInTransactionAsync(async transaction => {
      const place = await host.messages.findWaitingPlaceAsync(chat.id, [], null, transaction);
      await host.messages.makeRoomAsync(place, 1, transaction);
      WaitingPlaceTests.copyStopped(host, "during");
    });
    WaitingPlaceTests.copyStopped(host, "behind");

    Assert.areEqual("0:u0,1:u0-1", await WaitingPlaceTests.reopenedAsync(host, chat, "during"));
    Assert.areEqual("1:u0,2:u0-1", await WaitingPlaceTests.reopenedAsync(host, chat, "behind"));
  }

  @TestMethod
  public givesOnlyTheMovesARoomNeeds(): void {
    const place = new WaitingPlace("c1", 3, [new MessageRow("a", 3), new MessageRow("b", 5)], [new MessageRow("w", 4), new MessageRow("x", 6)]);
    const textOf = (moves: readonly MessageMove[]): string => moves.map(t => `${t.messageId}:${t.from}>${t.to}`).join();

    Assert.areEqual(5, place.sequence);
    Assert.areEqual("b:5>4,w:4>5", textOf(place.movesFor(0)));
    Assert.areEqual("b:5>4,w:4>7,x:6>8", textOf(place.movesFor(2)));
  }

  private static async makeRoomAsync(host: CoreHost, chat: Chat, count: number, startingId: string | null = null,
    startedIds: readonly string[] = []): Promise<string> {
    return host.context.database.connection.runInTransactionAsync(async transaction => {
      const place = await host.messages.findWaitingPlaceAsync(chat.id, startedIds, startingId, transaction);
      const moved: MovedMessages = await host.messages.makeRoomAsync(place, count, transaction);
      return `${place.sequence}:${moved.isEmpty}:${moved.messages.map(t => t.id).join()}`;
    });
  }

  private static copyStopped(host: CoreHost, name: string): void {
    const folder = join(host.directory.path, name);
    mkdirSync(folder);
    for (const file of [TestDatabase.FILE_NAME, `${TestDatabase.FILE_NAME}-wal`].filter(t => existsSync(join(host.directory.path, t))))
      copyFileSync(join(host.directory.path, file), join(folder, file));
  }

  private static async reopenedAsync(host: CoreHost, chat: Chat, name: string): Promise<string> {
    await using context = await TestDatabase.openAsync(join(host.directory.path, name));
    return (await new MessagesService(context).listAsync(new MessageListParams(chat.id, null))).map(t => `${t.sequence}:${t.id}`).join();
  }

  private static async storedAsync(host: CoreHost): Promise<string> {
    const rows = await host.context.database.connection.queryAsync(new SqlQuery("SELECT m.id, m.sequence, m.json, f.sequence AS factsSequence, "
      + "(SELECT COUNT(*) FROM __changes) AS changes FROM messages m JOIN messageFacts f ON f.messageId = m.id ORDER BY m.id"));
    return rows.map(t => [t.readString("id"), t.readInteger("sequence"), t.readString("json"), t.readInteger("factsSequence"), t.readInteger("changes")].join())
      .join("|");
  }

  private static async askAsync(host: CoreHost, chat: Chat, id: string, sequence: number, ...replies: readonly MessageStatus[]): Promise<void> {
    await host.messages.insertAsync(new Message(id, chat.id, sequence, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t"));
    for (const [index, status] of replies.entries())
      await host.messages.insertAsync(WaitingPlaceTests.replyOf(chat, `${id}-${index + 1}`, sequence + index + 1, id, status));
  }

  private static replyOf(chat: Chat, id: string, sequence: number, inReplyTo: string, status: MessageStatus): Message {
    const isOpen = status === MessageStatus.Pending || status === MessageStatus.Running;
    return new Message(id, chat.id, sequence, MessageAuthor.Provider, inReplyTo, status, [],
      new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false),
      "t", status === MessageStatus.Pending ? null : "t", isOpen ? null : "t");
  }

  private static async rowsAsync(host: CoreHost, chat: Chat): Promise<string> {
    const stored = await host.context.database.connection.queryAsync(new SqlQuery("SELECT id, sequence FROM messages WHERE chatId = ? ORDER BY sequence", [chat.id]));
    const read = await host.messages.listAsync(new MessageListParams(chat.id, null));
    const rows = stored.map(t => `${t.readInteger("sequence")}:${t.readString("id")}`).join();
    Assert.areEqual(rows, read.map(t => `${t.sequence}:${t.id}`).join());
    return rows;
  }
}
