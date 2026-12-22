/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Resources } from "@noldova/teamrun.core";
import { ChatSearchParams, DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { WholeReadSearch } from "../../fixtures/whole-read-search.fixture.js";

@TestClass
export class ChatSearchTests {
  private static readonly NEWER: number = 2_100;
  private static readonly addNewer: string =
    "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) "
    + "SELECT 'n' || i, m.chatId, i, m.status, json_set(m.json, '$.id', 'n' || i, '$.sequence', i), m.createdAt, m.updatedAt || printf('T%05d', i) FROM n, messages m WHERE m.id = ?";

  @TestMethod
  public async findsWhatReadingEveryMessageFound(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const old = await host.createChatAsync(project, "Old");
    const busy = await host.createChatAsync(project, "Busy");
    const waiting = await host.createChatAsync(project, "Waiting");
    const pair = await host.createChatAsync(project, "Pair");
    const split = await host.createChatAsync(project, "Split");
    const titled = await host.createChatAsync(project, "Release notes and AI");
    const inside = await host.createChatAsync(project, "Inside");
    const apart = await host.createChatAsync(project, "Apart");
    await host.messages.insertAsync(ChatSearchTests.ended("old", old.id, 0, ["Ask the AI"], "2026-01-01"));
    await host.messages.insertAsync(ChatSearchTests.ended("first", pair.id, 0, ["The tunnel from the north"], "2026-01-02"));
    await host.messages.insertAsync(ChatSearchTests.ended("second", pair.id, 1, ["The tunnel from the south"], "2026-01-03"));
    await host.messages.insertAsync(ChatSearchTests.ended("whole", split.id, 0, ["Here are the Release Notes", "done"], "2026-01-04"));
    await host.messages.insertAsync(ChatSearchTests.ended("apart", split.id, 1, ["The release", "notes follow"], "2026-01-05"));
    await host.messages.insertAsync(ChatSearchTests.ended("onlyApart", busy.id, 0, ["The release", "notes follow"], "2026-01-06"));
    await host.messages.insertAsync(ChatSearchTests.ended("title", titled.id, 0, ["Release notes, by the AI"], "2026-01-07"));
    await host.messages.insertAsync(ChatSearchTests.ended("inside", inside.id, 0, ["The main gate"], "2026-01-07"));
    await host.messages.insertAsync(ChatSearchTests.ended("word", apart.id, 0, [`The main gate ${"stays shut ".repeat(12)}until the AI opens it`], "2026-01-07"));
    await host.messages.insertAsync(ChatSearchTests.reply("running", old.id, 1, MessageStatus.Running, "Migrating the tables"));
    await host.messages.insertAsync(ChatSearchTests.reply("paused", waiting.id, 0, MessageStatus.AwaitingApproval, "May I drop the tables, 100% sure?"));
    await host.context.database.connection.executeAsync(new SqlQuery(ChatSearchTests.addNewer, [ChatSearchTests.NEWER, "onlyApart"]));
    await host.context.database.connection.executeAsync(new SqlQuery(`${Resources.indexMessageText} AND m.id GLOB 'n[0-9]*'`));
    await ChatSearchTests.finishAsync(host, "first", "2026-02-01");
    const whole = new WholeReadSearch(host.context.database.connection);

    for (const query of ["AI", "ai", "a", "%", "release notes", "RELEASE", "notes", "tunnel", "tables", "ta", "drop the", "100%", "migrating", "done", "nothing", "zq",
      " AI ", " ai", "AI ", "  AI", " tunnel ", "tunnel  ", " main "])
      Assert.areEqual((await whole.findAsync(query)).join("\n"), (await ChatSearchTests.findAsync(host, query)).join("\n"), query);

    Assert.areEqual(`${old.id} old: Ask the AI`, (await ChatSearchTests.findAsync(host, "AI")).find(t => t.startsWith(old.id)));
    const spaced = (await ChatSearchTests.findAsync(host, " AI ")).join("\n");
    Assert.isTrue(spaced.startsWith(`${apart.id} word: `) && spaced.endsWith("until the AI opens it"), spaced);
    Assert.areEqual(`${pair.id} first: The tunnel from the north`, (await ChatSearchTests.findAsync(host, "tunnel")).join());
    Assert.areEqual([`${split.id} whole`, `${titled.id} null`].toSorted().join(),
      (await ChatSearchTests.findAsync(host, "release notes")).map(t => t.slice(0, t.indexOf(":"))).join());
  }

  @TestMethod
  public async findsAReplysTextWhileItRunsWhileItWaitsAndOnceItEnds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    const found: string[] = [];
    await host.messages.insertAsync(ChatSearchTests.reply("m1", chat.id, 0, MessageStatus.Running, "Dropping the tables"));
    for (const status of [MessageStatus.Running, MessageStatus.AwaitingApproval, MessageStatus.Completed]) {
      await host.messages.updateAsync(ChatSearchTests.reply("m1", chat.id, 0, status, "Dropping the tables"));
      found.push(...await ChatSearchTests.findAsync(host, "tables"), ...await ChatSearchTests.findAsync(host, "ta"));
    }

    Assert.areEqual(Array.from({ length: 6 }, () => `${chat.id} m1: Dropping the tables`).join("\n"), found.join("\n"));
  }

  @TestMethod
  public async stopsAtItsLimitWithTheChatsUpdatedLast(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const ids: string[] = [];
    for (const [index, day] of ["2026-01-02", "2026-01-04", "2026-01-03"].entries()) {
      const chat = await host.createChatAsync(project, `Chat ${index}`);
      await host.messages.insertAsync(ChatSearchTests.ended(`m${index}`, chat.id, 0, index === 1 ? ["A tunnel", "apart"] : ["A tunnel apart"], day));
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET updatedAt = ?, json = json_set(json, '$.updatedAt', ?) WHERE id = ?", [day, day, chat.id]));
      ids.push(chat.id);
    }

    const one = (await host.chats.searchAsync(new ChatSearchParams("tunnel apart", 1))).hits;
    const all = (await host.chats.searchAsync(new ChatSearchParams("tunnel", 2))).hits;

    Assert.areEqual([ids[2], ids[1], ids[2]].join(), [...one, ...all].map(t => t.chatId).join());
  }

  private static async findAsync(host: CoreHost, query: string): Promise<readonly string[]> {
    return (await host.chats.searchAsync(new ChatSearchParams(query, 50))).hits.map(t => WholeReadSearch.describe(t.chatId, t.messageId, t.snippet)).toSorted();
  }

  private static async finishAsync(host: CoreHost, id: string, at: string): Promise<void> {
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET updatedAt = ? WHERE id = ?", [at, id]));
  }

  private static ended(id: string, chatId: string, sequence: number, texts: readonly string[], at: string): Message {
    return new Message(id, chatId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      texts.map((t, index) => new MessageDetail(index, DetailKind.Text, t, null, at)), null, at, null, at);
  }

  private static reply(id: string, chatId: string, sequence: number, status: MessageStatus, text: string): Message {
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    return new Message(id, chatId, sequence, MessageAuthor.Provider, null, status,
      [new MessageDetail(0, DetailKind.Text, text, null, "2026-01-08"), new MessageDetail(1, DetailKind.Note, "Not text: tunnel", null, "2026-01-08")], provenance,
      "2026-01-08", "2026-01-08", status === MessageStatus.Completed ? "2026-01-08" : null);
  }
}
