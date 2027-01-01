/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mock } from "node:test";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ChatsService, Resources } from "@noldova/teamrun.core";
import { ChatFindParams, ChatIdParams, ChatRenameParams, ChatSearchParams, DetailKind, ErrorCode, Message, MessageAuthor, MessageDetail, MessageStatus, MethodName,
  ObservedSettings, Provenance, Request, RequestedSettings } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { SecondConnectionReader } from "../../fixtures/second-connection-reader.fixture.js";
import { SnippetCase } from "../../fixtures/snippet-case.fixture.js";
import { WholeReadSearch } from "../../fixtures/whole-read-search.fixture.js";

@TestClass
export class ChatSearchTests {
  private static readonly NEWER: number = 2_100;
  private static readonly addNewer: string =
    "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?) INSERT INTO messages (id, chatId, sequence, status, json, createdAt, updatedAt) "
    + "SELECT 'n' || i, m.chatId, i, m.status, json_set(m.json, '$.id', 'n' || i, '$.sequence', i), m.createdAt, m.updatedAt || printf('T%05d', i) FROM n, messages m WHERE m.id = ?";

  @TestMethod
  public async stopsAOneLetterTitleSearchBeforeItsNextBatchAndCountsAllTitlesWhenItFinishes(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    for (let i = 0; i < Resources.firstSearchStepRows; i++)
      await host.createChatAsync(project, "Tools");
    const newest = await host.createChatAsync(project, "Tools again");
    const params = new ChatFindParams("T", 1);
    const controller = new AbortController();
    setImmediate(() => controller.abort());
    const response = await host.dispatcher.dispatch(new Request("r", MethodName.ChatFind, params.toJson()), controller.signal);
    Assert.isTrue(response.hasErrors);

    const found = await host.chats.findChatsAsync(params);
    Assert.areEqual(newest.id, found.hits[0]?.chatId);
    Assert.areEqual(Resources.firstSearchStepRows + 1, found.total);
  }

  @TestMethod
  public async refusesAPatternOverTheLimitInEverySearchAndStillFindsTheNextQuery(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Tools");
    await host.messages.insertAsync(ChatSearchTests.ended("seed", chat.id, 0, ["Tools"], "2026-01-01"));
    for (const query of [" AI".repeat(6_000), "x".repeat(12_500), "界".repeat(16_667), "x".repeat(50_001)])
      for (const search of ChatSearchTests.searches(host, query)) {
        const refused = await Assert.throwsAsync(search, ServiceException);
        Assert.areEqual(`${ErrorCode.TooLarge} ${Resources.searchTooLong}`, `${refused.info.name} ${refused.message}`);
      }

    for (const search of ChatSearchTests.searches(host, " Tools "))
      Assert.areEqual(1, await search());
  }

  @TestMethod
  public async findsATextWhosePatternIsExactlyTheLimit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    for (const query of [`${"x".repeat(12_499)}11`, "界".repeat(16_666)]) {
      const chat = await host.createChatAsync(undefined, query);
      await host.messages.insertAsync(ChatSearchTests.ended(`seed-${chat.id}`, chat.id, 0, [query], "2026-01-01"));

      Assert.areEqual(Resources.maximumSearchPatternBytes, Buffer.byteLength(Resources.formatGlobPattern(query)));
      for (const search of ChatSearchTests.searches(host, query))
        Assert.areEqual(1, await search());
    }
  }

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
    const order: string[] = [];
    const listening = new Promise<void>(resolve => setImmediate(resolve)).then(async () => {
      await host.context.database.connection.queryAsync(new SqlQuery(Resources.countChats));
      order.push("read");
    });
    const earlier = await host.chats.searchMessagesAsync(new ChatSearchParams(" AI ", 1));
    order.push("search");
    await listening;
    Assert.areEqual("read,search", order.join());
    Assert.areEqual(3, earlier.total);
    Assert.isFalse(earlier.capped);
    const spaced = (await ChatSearchTests.findAsync(host, " AI ")).join("\n");
    Assert.isTrue(spaced.includes(`${apart.id} word: `) && spaced.includes("until the AI opens it"), spaced);
    Assert.areEqual(`${pair.id} first: The tunnel from the north`, (await ChatSearchTests.findAsync(host, "tunnel")).join());
    Assert.areEqual([`${split.id} whole`, `${titled.id} null`].toSorted().join(),
      (await ChatSearchTests.findAsync(host, "release notes")).map(t => t.slice(0, t.indexOf(":"))).join());
  }

  @TestMethod
  public async findsTheMessagesThatReadingEveryMessageFoundWithTheSpacesTypedAroundAText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Doors");
    const texts = [["The main gate"], [`The main gate ${"stays shut ".repeat(12)}until the AI opens it`], ["AI"], ["Ask the AI"], ["AI first"], ["Two  AI spaces"],
      ["A plan", "ai", "parts"], ["The\nAI\nline"], ["a b", "again"], ["\"AI\" quoted, and 100% AI"]];
    for (const [index, parts] of texts.entries())
      await host.messages.insertAsync(ChatSearchTests.ended(`m${index}`, chat.id, index, parts, "2026-01-01"));
    const whole = new WholeReadSearch(host.context.database.connection);

    for (const query of ["AI", " AI ", " ai", "AI ", "  AI", "AI  ", " main ", "main", " main", " a ", "a ", " a", "\"AI\" ", " 100% ", " gate\n", " nothing "]) {
      const found = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 50));
      const expected = await whole.findMessagesAsync(query);
      Assert.areEqual(expected.join("\n"), found.hits.map(t => WholeReadSearch.describe(t.chatId, t.messageId, t.snippet)).join("\n"), query);
      Assert.areEqual(expected.length, found.total, query);
    }

    const spaced = (await host.chats.searchMessagesAsync(new ChatSearchParams(" AI ", 50))).hits;
    Assert.areEqual("m9,m7,m6,m5,m4,m3,m2,m1", spaced.map(t => t.messageId).join());
    Assert.isTrue(spaced.at(-1)?.snippet.endsWith("until the AI opens it") === true, spaced.at(-1)?.snippet);
  }

  @TestMethod
  public async refusesAnAlreadyCancelledPlainSearchBeforeReadingTheIndex(): Promise<void> {
    await using host = await CoreHost.createAsync();
    for (const query of ["AI", "plain"]) {
      const request = new Request("r", MethodName.MessageSearch, new ChatSearchParams(query, 1).toJson());
      const response = await host.dispatcher.dispatch(request, AbortSignal.abort());

      Assert.isTrue(response.hasErrors, query);
    }
  }

  @TestMethod
  public async stopsBeforeTheNextBatchWhenANewQueryCancelsTheOldOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Tools");
    await host.messages.insertAsync(ChatSearchTests.ended("seed", chat.id, 0, ["start part"], "2026-01-01"));
    await host.context.messageShortening.whenEndedAsync();
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery(ChatSearchTests.addNewer, [ChatSearchTests.NEWER, "seed"]));
    await connection.executeAsync(new SqlQuery(`${Resources.indexMessageText} AND m.id GLOB 'n[0-9]*'`));
    for (const query of [" art ", " zz ", "start", "s", "zz"]) {
      const request = new Request("r", MethodName.MessageSearch, new ChatSearchParams(query, 1).toJson());
      const controller = new AbortController();
      const reads = mock.method(connection, "runInTransactionAsync");
      setImmediate(() => controller.abort());
      const response = await host.dispatcher.dispatch(request, controller.signal);
      const batches = reads.mock.callCount();
      reads.mock.restore();

      Assert.isTrue(response.hasErrors, query);
      Assert.areEqual(1, batches);
    }
  }

  @TestMethod
  public async countsSpacedWordsAcrossBatchesAfterFillingTheResultPage(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const params = new ChatSearchParams(" AI ", 1);
    Assert.areEqual(0, (await host.chats.searchMessagesAsync(params)).total);
    const chat = await host.createChatAsync(undefined, "Tools");
    await host.messages.insertAsync(ChatSearchTests.ended("seed", chat.id, 0, ["AI"], "2026-01-01"));
    const connection = host.context.database.connection;
    await connection.executeAsync(new SqlQuery(ChatSearchTests.addNewer, [ChatSearchTests.NEWER, "seed"]));
    await connection.executeAsync(new SqlQuery(`${Resources.indexMessageText} AND m.id GLOB 'n[0-9]*'`));
    const result = await host.chats.searchMessagesAsync(params);
    Assert.areEqual(`n${ChatSearchTests.NEWER}`, result.hits.map(t => t.messageId).join());
    Assert.areEqual(Resources.messageSearchCountCap, result.total);
    Assert.isTrue(result.capped);
  }

  @TestMethod
  public async matchesSpacesAtLineAndTextEdgesInTitlesAndMessagesLikeAFullRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const texts = ["AI tools", "Ask AI", "AI", "Use\nAI\nnow", "Use\r\nAI\r\nnow", "TRAIL", "said", "AI.", "(AI)", "Use AI!", "AI\ttools", "AI tools today", "AItools", "xAI"];
    for (const [index, text] of texts.entries()) {
      await host.createChatAsync(project, text);
      const chat = await host.createChatAsync(project, `Topic ${index}`);
      await host.messages.insertAsync(ChatSearchTests.ended(`edge${index}`, chat.id, 0, [text], "2026-01-01"));
    }
    const whole = new WholeReadSearch(host.context.database.connection);
    for (const query of [" AI", "AI ", " AI ", " ai tools ", " tools ", " A ", " AI. ", "AI"]) {
      const titles = await host.chats.findChatsAsync(new ChatFindParams(query, 50));
      const matching = texts.filter(t => WholeReadSearch.matches(t, query));
      Assert.areEqual(matching.toSorted().join("|"), titles.hits.map(t => t.title).toSorted().join("|"), query);
      Assert.areEqual(matching.length, titles.total, query);
      const limited = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 1));
      Assert.areEqual(matching.length, limited.total, query);
      Assert.areEqual((await whole.findAsync(query)).join("\n"), (await ChatSearchTests.findAsync(host, query)).join("\n"), query);
      const expected = await whole.findMessagesAsync(query);
      const found = await host.chats.searchMessagesAsync(new ChatSearchParams(query, 50));
      Assert.areEqual(expected.join("\n"), found.hits.map(t => WholeReadSearch.describe(t.chatId, t.messageId, t.snippet)).join("\n"), query);
      Assert.areEqual(expected.length, found.total, query);
    }
  }

  @TestMethod
  public async showsTheMatchItselfInTheSnippetWithTheWhitespaceTypedAroundAndInsideAText(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const far = "x".repeat(150);
    const greek = "\u03ba\u03cc\u03c3\u03bc\u03bf\u03c2 \u03c4\u03ad\u03bb\u03bf\u03c2";
    const cases = [
      new SnippetCase(" AI ", `The main gate ${far} AI `, `…${"x".repeat(39)} AI`),
      new SnippetCase(" AI", ` AI starts, ${far} AI again`, `AI starts, ${"x".repeat(109)}…`),
      new SnippetCase("  AI", `one AI here ${far} two  AI there`, `…${"x".repeat(35)} two AI there`),
      new SnippetCase(" AI ", `a\tAI\nb ${far} AI b`, `…${"x".repeat(39)} AI b`),
      new SnippetCase("AI\n", `AI b ${far} AI\nc`, `…${"x".repeat(39)} AI c`),
      new SnippetCase("big\ngate", `big gate ${far} big\ngate end`, `…${"x".repeat(39)} big gate end`),
      new SnippetCase("\u03c3 ", `${far} ${greek}`, `…${"x".repeat(34)} ${greek}`),
      new SnippetCase(" SAFE", `safe ${far} \u017fafe b`, `safe ${"x".repeat(115)}…`),
      new SnippetCase("[a-\\]^", `a-b ${far} [A-\\]^ b`, `…${"x".repeat(39)} [A-\\]^ b`)
    ];
    for (const [index, { query, text, snippet }] of cases.entries()) {
      const chat = await host.createChatAsync(undefined, "Doors");
      await host.messages.insertAsync(ChatSearchTests.ended(`m${index}`, chat.id, 0, [text], "2026-01-01"));
      const single = (await host.chats.searchMessagesAsync(new ChatSearchParams(query, 50))).hits;
      const grouped = (await host.chats.searchAsync(new ChatSearchParams(query, 50))).hits;

      Assert.areEqual(snippet, single.find(t => t.chatId === chat.id)?.snippet, `messages, case ${index}`);
      Assert.areEqual(snippet, grouped.find(t => t.chatId === chat.id)?.snippet, `chats, case ${index}`);
    }
  }

  @TestMethod
  public startsTheSnippetWhereTheTextDoesWithoutAMatch(): void {
    Assert.areEqual("one two", Resources.formatSnippet("  one\n two", `${" ".repeat(60)}three`));
    Assert.areEqual(`one ${"x".repeat(Resources.snippetLength - 4)}…`, Resources.formatSnippet(`one ${"x".repeat(200)}`, `${" ".repeat(60)}three`));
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

  @TestMethod
  public async takesOverOnlyAsManyFoundChatsAsItNeedsAndMoreWhenOneDoesntHoldTheTextOnItsOwn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const ids: string[] = [];
    for (let index = 0; index < 8; index++) {
      const chat = await host.createChatAsync(undefined, `Chat ${index}`);
      const day = `2026-01-0${index + 1}`;
      await host.messages.insertAsync(ChatSearchTests.ended(`m${index}`, chat.id, 0, index === 6 ? ["A tunnel", "apart"] : ["A tunnel apart"], day));
      await host.context.database.connection.executeAsync(new SqlQuery("UPDATE chats SET updatedAt = ?, json = json_set(json, '$.updatedAt', ?) WHERE id = ?", [day, day, chat.id]));
      ids.push(chat.id);
    }
    await using reader = new SecondConnectionReader(host.directory.path);

    const hits = (await new ChatsService(host.context, host.drafts, host.log, reader).searchAsync(new ChatSearchParams("tunnel apart", 2))).hits;

    Assert.areEqual(`${ids[7]},${ids[5]}`, hits.map(t => t.chatId).join());
    Assert.areEqual("0,2,4", reader.counts.join());
  }

  @TestMethod
  public async readsTheIndexOnlyThroughTheBackgroundReader(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    await host.messages.insertAsync(ChatSearchTests.ended("m1", chat.id, 0, ["Two small tunnels"], "2026-01-01"));
    await using reader = new SecondConnectionReader(host.directory.path);
    const chats = new ChatsService(host.context, host.drafts, host.log, reader);
    const found: string[] = [];

    for (const query of ["tunnels", " small ", "tw", "nowhere"]) {
      const messages = await chats.searchMessagesAsync(new ChatSearchParams(query, 50));
      const hits = (await chats.searchAsync(new ChatSearchParams(query, 50))).hits;
      found.push(`${query}: ${messages.total} ${messages.hits.map(t => t.messageId).join()} ${hits.map(t => t.messageId).join()}`);
    }

    Assert.areEqual(["tunnels: 1 m1 m1", " small : 1 m1 m1", "tw: 1 m1 m1", "nowhere: 0  "].join("|"), found.join("|"));
    Assert.areEqual([
      Resources.selectPhraseStep, Resources.selectChatsByTitle, Resources.selectChatsMatching,
      Resources.selectEdgeStep, Resources.selectChatsByTitle, Resources.selectChatsMatching,
      Resources.selectSearchStep, Resources.selectChatsByTitle, Resources.selectChatsContaining,
      Resources.selectPhraseStep, Resources.selectChatsByTitle, Resources.selectChatsMatching
    ].join("|"), reader.statements.join("|"));
  }

  @TestMethod
  public async refusesWhatItReadFromAnIndexThatCameToBeOwedMeanwhile(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    await host.messages.insertAsync(ChatSearchTests.ended("m1", chat.id, 0, ["Two small tunnels"], "2026-01-01"));
    const connection = host.context.database.connection;
    await using reader = new SecondConnectionReader(host.directory.path, async () => {
      await connection.runInTransactionAsync(t => t.queryAsync(new SqlQuery(Resources.oweIndex)));
    });
    const chats = new ChatsService(host.context, host.drafts, host.log, reader);
    const params = new ChatSearchParams("tunnels", 50);

    for (const search of [() => chats.searchMessagesAsync(params), () => chats.searchAsync(params)]) {
      const refused = await Assert.throwsAsync(search, ServiceException);
      await host.context.whenReclaimedAsync();
      Assert.areEqual(`${ErrorCode.Unavailable} ${Resources.searchNotReady}`, `${refused.info.name} ${refused.message}`);
    }
    Assert.areEqual(2, reader.statements.length);
  }

  @TestMethod
  public async refusesToSayNothingWasFoundWhenTheIndexCameToBeOwedAfterTheTitlesWereRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await host.createChatAsync(undefined, "Waiting");
    const connection = host.context.database.connection;
    let reads = 0;
    await using reader = new SecondConnectionReader(host.directory.path, async () => {
      if (++reads === 2)
        await connection.runInTransactionAsync(t => t.queryAsync(new SqlQuery(Resources.oweIndex)));
    });
    const chats = new ChatsService(host.context, host.drafts, host.log, reader);

    const refused = await Assert.throwsAsync(() => chats.searchAsync(new ChatSearchParams("nowhere", 50)), ServiceException);
    await host.context.whenReclaimedAsync();

    Assert.areEqual(`${ErrorCode.Unavailable} ${Resources.searchNotReady}`, `${refused.info.name} ${refused.message}`);
    Assert.areEqual("0,0", reader.counts.join());
  }

  @TestMethod
  public async leavesOutAMessageWhoseTextChangedAfterTheIndexWasRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    for (const [index, id] of ["m1", "m2", "m3"].entries())
      await host.messages.insertAsync(ChatSearchTests.ended(id, chat.id, index, ["Two small tunnels"], "2026-01-01"));
    await using reader = new SecondConnectionReader(host.directory.path, () =>
      host.messages.updateAsync(ChatSearchTests.ended("m2", chat.id, 1, ["Two small bridges"], "2026-01-01")));

    const result = await new ChatsService(host.context, host.drafts, host.log, reader).searchMessagesAsync(new ChatSearchParams("tunnels", 50));

    Assert.areEqual("m3,m1", result.hits.map(t => t.messageId).join());
  }

  @TestMethod
  public async leavesOutAChatRenamedDeletedOrRewrittenAfterTheChatsWereRead(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const renamed = await host.createChatAsync(undefined, "Tunnels one");
    const deleted = await host.createChatAsync(undefined, "Tunnels two");
    const kept = await host.createChatAsync(undefined, "Tunnels three");
    const rewritten = await host.createChatAsync(undefined, "Waiting");
    await host.messages.insertAsync(ChatSearchTests.ended("m1", rewritten.id, 0, ["Two small tunnels"], "2026-01-01"));
    let reads = 0;
    await using reader = new SecondConnectionReader(host.directory.path, async () => {
      reads++;
      if (reads === 1) {
        await host.chats.renameAsync(new ChatRenameParams(renamed.id, "Bridges"));
        await host.chats.deleteAsync(new ChatIdParams(deleted.id));
        return;
      }
      await host.messages.updateAsync(ChatSearchTests.ended("m1", rewritten.id, 0, ["Two small bridges"], "2026-01-01"));
    });

    const result = await new ChatsService(host.context, host.drafts, host.log, reader).searchAsync(new ChatSearchParams("tunnels", 50));

    Assert.areEqual(kept.id, result.hits.map(t => t.chatId).join());
  }

  @TestMethod
  public async givesTheReaderItsSignalAndReadsNothingMoreOnceItAborts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const reason = new Error("A newer search came.");
    const controller = new AbortController();
    await using reader = new SecondConnectionReader(host.directory.path, () => Promise.resolve(controller.abort(reason)));
    const chats = new ChatsService(host.context, host.drafts, host.log, reader);
    const own = mock.method(host.context.database.connection, "runInTransactionAsync");

    const refused = await Assert.throwsAsync(() => chats.searchMessagesAsync(new ChatSearchParams("tunnels", 50), controller.signal), Error);
    const calls = own.mock.callCount();
    own.mock.restore();

    Assert.areEqual(reason.message, refused.message);
    Assert.areEqual(controller.signal, reader.signals[0]);
    Assert.areEqual("1 0", `${reader.statements.length} ${calls}`);
  }

  @TestMethod
  public async readsTheMessagesItFoundInStepsThatLetOtherRequestsInBetween(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    for (let index = 0; index < 30; index++)
      await host.messages.insertAsync(ChatSearchTests.ended(`m${index}`, chat.id, index, ["Two small tunnels"], "2026-01-01"));
    const read = mock.method(host.context.messageTable, "queryAsync");

    const result = await host.chats.searchMessagesAsync(new ChatSearchParams("tunnels", 25));
    const steps = read.mock.calls.map(t => t.arguments[0].query).filter(t => t.text === Resources.selectSearchHits).map(t => t.parameters.slice(1, 3).map(Number));
    read.mock.restore();

    Assert.areEqual(Array.from({ length: 25 }, (_, t) => `m${29 - t}`).join(), result.hits.map(t => t.messageId).join());
    Assert.areEqual(30, result.total);
    Assert.areEqual(Resources.firstHitStepRows, steps[0]?.[0]);
    Assert.isTrue(steps.length >= 4 && steps.every(([rows = 0]) => rows <= Resources.maximumHitStepRows));
    Assert.areEqual(25, steps.reduce((total, [rows = 0]) => total + rows, 0));
  }

  @TestMethod
  public async readsNoFurtherMessagesOnceANewQueryCancelsTheOldOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chat = await host.createChatAsync(undefined, "Waiting");
    for (const [index, id] of ["m1", "m2", "m3"].entries())
      await host.messages.insertAsync(ChatSearchTests.ended(id, chat.id, index, ["Two small tunnels"], "2026-01-01"));
    const reason = new Error("A newer search came.");
    const controller = new AbortController();
    const table = host.context.messageTable;
    const queryAsync = table.queryAsync.bind(table);
    const read = mock.method(table, "queryAsync", (...values: Parameters<typeof queryAsync>) => {
      controller.abort(reason);
      return queryAsync(...values);
    });

    const refused = await Assert.throwsAsync(() => host.chats.searchMessagesAsync(new ChatSearchParams("tunnels", 50), controller.signal), Error);
    const calls = read.mock.callCount();
    read.mock.restore();

    Assert.areEqual(reason.message, refused.message);
    Assert.areEqual(1, calls);
  }

  private static searches(host: CoreHost, query: string): readonly (() => Promise<number>)[] {
    return [
      async () => (await host.chats.searchAsync(new ChatSearchParams(query, 10))).hits.length,
      async () => (await host.chats.findChatsAsync(new ChatFindParams(query, 10))).total,
      async () => (await host.chats.searchMessagesAsync(new ChatSearchParams(query, 10))).total
    ];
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
