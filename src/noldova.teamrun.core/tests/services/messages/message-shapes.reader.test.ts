/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageShapeListParams, type MessageShapes, MessageStatus, ObservedSettings, Provenance, RequestedSettings, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class MessageShapesReaderTests {
  private static readonly ids: readonly string[] = ["019b5a00-0000-7000-8000-000000000001", "019b5a00-03e8-7000-8000-000000000002", "note", "stopped", "long"];

  @TestMethod
  public async tellsWhoWroteEachMessageWhenAndHowLongItIs(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatId = await MessageShapesReaderTests.seedAsync(host);

    const all = await host.messages.listShapesAsync(new MessageShapeListParams(chatId, 5, 100));

    Assert.areEqual("0: 2025-12-26T09:31:48.096Z 27 16, 2025-12-26T09:31:49.096Z 12 null, null 0 null, null 7 null, null 3000 2000", MessageShapesReaderTests.textOf(all));
  }

  @TestMethod
  public async readsTheMessagesRightBeforeASequence(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatId = await MessageShapesReaderTests.seedAsync(host);

    const [middle, first, none, other] = await Promise.all([new MessageShapeListParams(chatId, 4, 2), new MessageShapeListParams(chatId, 1, 2),
      new MessageShapeListParams(chatId, 0, 2), new MessageShapeListParams("other", 2, 2)].map(t => host.messages.listShapesAsync(t)));

    Assert.areEqual("2 2, 0 1, 0 0, 0 0", [middle, first, none, other].map(t => `${t?.start} ${t?.messages.length}`).join(", "));
  }

  @TestMethod
  public async readsAMessageWithoutFactsOrWithDamagedJson(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatId = await MessageShapesReaderTests.seedAsync(host);
    await host.context.database.connection.executeAsync(new SqlQuery("DELETE FROM messageFacts"));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET json = '{' WHERE sequence = 0"));

    const shapes = await host.messages.listShapesAsync(new MessageShapeListParams(chatId, 2, 2));

    Assert.areEqual("null null", shapes.messages.map(t => String(t.personLineLength)).join(" "));
  }

  @TestMethod
  public async takesOnlyThePersonsOwnWordsForThePersons(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id: chatId } = await host.createChatAsync();
    const senders = [null, new MessageSender(chatId, null, "Claude"), new MessageSender("other", null, "Claude"), new MessageSender(chatId, null, "Build", true), null];
    for (const [sequence, sender] of senders.entries())
      await host.messages.insertAsync(new Message(`m${sequence}`, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, "Words", sequence === 4 ? { source: ProtocolResources.chatWakeSource } : null, "t")], null, "t", null, "t", [], null, null, [], sender));

    const { messages } = await host.messages.listShapesAsync(new MessageShapeListParams(chatId, 5, 5));

    Assert.areEqual("5 5 null null null", messages.map(t => String(t.personLineLength)).join(" "));
  }

  private static async seedAsync(host: CoreHost): Promise<string> {
    const chat = await host.createChatAsync();
    const texts = ["Short line\nThe longest line", "Дальше", null, "Stopped", "a".repeat(3_000)];
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const authors = [MessageAuthor.User, MessageAuthor.Provider, MessageAuthor.TeamRun, MessageAuthor.Provider, MessageAuthor.User];
    for (const [sequence, id] of MessageShapesReaderTests.ids.entries()) {
      const text = texts[sequence] ?? null;
      const details = [new MessageDetail(0, Object.isNull(text) ? DetailKind.Note : DetailKind.Text, text ?? String.empty, null, "t")];
      const author = authors[sequence] ?? MessageAuthor.User;
      await host.messages.insertAsync(new Message(id, chat.id, sequence, author, null, id === "stopped" ? MessageStatus.Interrupted : MessageStatus.Completed, details,
        author === MessageAuthor.Provider ? provenance : null, "t", null, "t"));
    }
    return chat.id;
  }

  private static textOf(shapes: MessageShapes): string {
    return `${shapes.start}: ${shapes.messages.map(t => `${t.createdAt} ${t.length} ${t.personLineLength}`).join(", ")}`;
  }
}
