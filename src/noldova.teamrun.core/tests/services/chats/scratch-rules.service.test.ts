/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { RequestDispatcher, Resources, ScratchRulesService, type TurnRequest } from "@noldova/teamrun.core";
import { ChatCreateParams, ChatIdParams, type ChatScratchCleanParams, type ChatScratchMeasureParams, ChatScratchSize, CommandStartParams, ErrorCode, MessageSendParams,
  MethodName, Request, RequestedSettings, ScratchRules, ScratchRulesResult, ScratchRulesRunParams, SenderEnvironment } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ScratchRulesServiceTests {
  private static readonly gigabyte: number = Resources.bytesPerGigabyte;

  @TestMethod
  public async cleansNothingUntilARuleIsChosenAndKeepsTheChoice(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ScratchRulesServiceTests.chatAsync(host, 400, 5);
    const usual = ScratchRules.fromJson(await ScratchRulesServiceTests.answerAsync(host, MethodName.ScratchRulesRead));
    const before = await ScratchRulesServiceTests.planAsync(host);

    const saved = await ScratchRulesServiceTests.answerAsync(host, MethodName.ScratchRulesSave, new ScratchRules(true, 7, false, 3, true).toJson());
    await ScratchRulesServiceTests.answerAsync(host, MethodName.ScratchRulesSave, new ScratchRules(true, 8, false, 3, true).toJson());
    const reread = new ScratchRulesService(host.context, host.scratch);

    Assert.areEqual(JSON.stringify(ScratchRules.usual.toJson()), JSON.stringify(usual.toJson()));
    Assert.areEqual("", before);
    Assert.areEqual(7, ScratchRules.fromJson(saved).unusedDays);
    Assert.areEqual(8, (await reread.readAsync()).unusedDays);
  }

  @TestMethod
  public async choosesTheChatsUnusedForTheGivenDaysAndNoEmptyOrDeletedOne(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const old = await ScratchRulesServiceTests.chatAsync(host, 31, 5);
    const exact = await ScratchRulesServiceTests.chatAsync(host, 30, 6);
    await ScratchRulesServiceTests.chatAsync(host, 29, 7);
    await ScratchRulesServiceTests.chatAsync(host, 90, 0);
    mkdirSync(join(host.context.chatScratch.prepare("gone")), { recursive: true });
    writeFileSync(join(host.context.chatScratch.pathOf("gone"), "a.txt"), "1");
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));

    Assert.areEqual(`${old}:5,${exact}:6`, await ScratchRulesServiceTests.planAsync(host));
  }

  @TestMethod
  public async countsAChatAsUnusedOnlyFromARestoreOn(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const old = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, true));
    await host.context.database.connection.runInTransactionAsync(async transaction => host.scratchRules.noteRestoredAsync(transaction));
    const restored = await ScratchRulesServiceTests.planAsync(host);
    await ScratchRulesServiceTests.roundAsync(host);
    const kept = existsSync(join(host.context.chatScratch.pathOf(old), `${old}.bin`));
    host.timer.advance(30 * Resources.millisecondsPerDay);

    Assert.areEqual("", restored);
    Assert.isTrue(kept);
    Assert.areEqual(`${old}:5`, await ScratchRulesServiceTests.planAsync(host));
  }

  @TestMethod
  public async cleansNothingForTheTotalUntilTheDaysAfterARestoreHavePassed(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const size = ScratchRulesServiceTests.gigabyte;
    const old = await ScratchRulesServiceTests.chatAsync(host, 40, size);
    const used = await ScratchRulesServiceTests.chatAsync(host, 50, size);
    await host.scratchRules.saveAsync(new ScratchRules(false, 30, true, 1, true));
    await host.context.database.connection.runInTransactionAsync(async transaction => host.scratchRules.noteRestoredAsync(transaction));
    const restored = await ScratchRulesServiceTests.planAsync(host);
    await ScratchRulesServiceTests.roundAsync(host);
    const asked = host.trash.asked.length;
    host.timer.advance(30 * Resources.millisecondsPerDay);
    await ScratchRulesServiceTests.useAsync(host, used, 1);

    Assert.areEqual("", restored);
    Assert.areEqual(0, asked);
    Assert.areEqual(`${old}:${size}`, await ScratchRulesServiceTests.planAsync(host));
  }

  @TestMethod
  public async choosesTheOtherChatsWhenOneIsDeletedWhileItCounts(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 42, 5);
    const second = await ScratchRulesServiceTests.chatAsync(host, 41, 6);
    const third = await ScratchRulesServiceTests.chatAsync(host, 40, 7);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const measureAsync = host.scratch.measureAsync.bind(host.scratch);
    mock.method(host.scratch, "measureAsync", async (params: ChatScratchMeasureParams, signal?: AbortSignal) => {
      if (params.chatId === second)
        await host.chats.deleteAsync(new ChatIdParams(second));
      return await measureAsync(params, signal);
    });

    Assert.areEqual(`${first}:5,${third}:7`, await ScratchRulesServiceTests.planAsync(host));
  }

  @TestMethod
  public async choosesTheOtherChatsWhenTheDiskOfOneDoesNotAnswer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 42, 5);
    const stuck = await ScratchRulesServiceTests.chatAsync(host, 41, 6);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const measureAsync = host.scratch.measureAsync.bind(host.scratch);
    mock.method(host.scratch, "measureAsync", async (params: ChatScratchMeasureParams, signal?: AbortSignal) => {
      if (params.chatId === stuck)
        throw new ServiceException(ErrorCode.Unavailable, Resources.scratchCountStuck, []);
      return await measureAsync(params, signal);
    });

    Assert.areEqual(`${first}:5`, await ScratchRulesServiceTests.planAsync(host));
  }

  @TestMethod
  public async choosesTheChatsUsedLongestAgoUntilTheRestFitsTheTotal(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const size = ScratchRulesServiceTests.gigabyte;
    const newest = await ScratchRulesServiceTests.chatAsync(host, 1, size);
    const oldest = await ScratchRulesServiceTests.chatAsync(host, 9, size);
    const middle = await ScratchRulesServiceTests.chatAsync(host, 5, 1);
    await host.scratchRules.saveAsync(new ScratchRules(false, 1, true, 2, false));
    const over = await ScratchRulesServiceTests.planAsync(host);

    await host.scratchRules.saveAsync(new ScratchRules(false, 1, true, 3, false));
    const under = await ScratchRulesServiceTests.planAsync(host);
    await host.scratchRules.saveAsync(new ScratchRules(true, 5, true, 1, false));
    const both = await ScratchRulesServiceTests.planAsync(host);

    Assert.areEqual(`${oldest}:${size}`, over);
    Assert.areEqual("", under);
    Assert.areEqual(`${oldest}:${size},${middle}:1`, both);
    Assert.isTrue(existsSync(host.context.chatScratch.pathOf(newest)));
  }

  @TestMethod
  public async leavesOutAChatWhoseReplyRunsAndCountsItsSizeInTheTotal(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const busy = await ScratchRulesServiceTests.chatAsync(host, 0, ScratchRulesServiceTests.gigabyte);
    const other = await ScratchRulesServiceTests.chatAsync(host, 0, 4);
    await host.scratchRules.saveAsync(new ScratchRules(true, 1, true, 1, false));
    const during: string[] = [];
    host.adapter.holdTurn = async () => {
      await ScratchRulesServiceTests.useAsync(host, busy, 60);
      during.push(await ScratchRulesServiceTests.planAsync(host));
      during.push(JSON.stringify((await host.scratchRules.runAsync(await ScratchRulesServiceTests.askAsync(host, busy))).toJson()));
    };
    await ScratchRulesServiceTests.sendAsync(host, busy);
    await host.engine.waitForIdle();

    Assert.areEqual([`${other}:4`, JSON.stringify(new ScratchRulesResult(0, 0, 0).toJson())].join(), during.join());
    Assert.areEqual(0, host.trash.asked.length);
  }

  @TestMethod
  public async movesOnlyWhatTheRulesStillChooseAmongTheAskedChats(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const asked = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    const unasked = await ScratchRulesServiceTests.chatAsync(host, 40, 6);
    const recent = await ScratchRulesServiceTests.chatAsync(host, 2, 7);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));

    const result = ScratchRulesResult.fromJson(await ScratchRulesServiceTests.answerAsync(host, MethodName.ScratchRulesRun,
      (await ScratchRulesServiceTests.askAsync(host, asked, recent, "gone")).toJson()));

    Assert.areEqual("1,0,5", [result.cleaned, result.kept, result.size].join());
    Assert.areEqual(`${asked}.bin`, host.trash.asked.join());
    Assert.isTrue([unasked, recent].every(t => existsSync(join(host.context.chatScratch.pathOf(t), `${t}.bin`))));
    Assert.isFalse(Object.isNull(await host.chats.findAsync(asked)));
  }

  @TestMethod
  public async keepsAChatUsedOrDeletedMeanwhileOneInUseAndWhatTheTrashRefuses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 50, 1);
    const used = await ScratchRulesServiceTests.chatAsync(host, 49, 2);
    const inUse = await ScratchRulesServiceTests.chatAsync(host, 48, 3);
    const refused = await ScratchRulesServiceTests.chatAsync(host, 47, 4);
    const deleted = await ScratchRulesServiceTests.chatAsync(host, 46, 5);
    writeFileSync(join(host.context.chatScratch.pathOf(refused), "more.txt"), "123456");
    host.trash.refused.add(`${refused}.bin`);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    host.trash.onMove = async name => {
      if (name !== `${first}.bin`)
        return;
      await ScratchRulesServiceTests.sendAsync(host, used);
      await host.engine.waitForIdle();
      await host.context.scratchActivity.enterAsync(inUse, new AbortController().signal);
      await host.chats.deleteAsync(new ChatIdParams(deleted));
    };

    const result = await host.scratchRules.runAsync(await ScratchRulesServiceTests.askAsync(host, first, used, inUse, refused, deleted));

    Assert.areEqual("1,4,7", [result.cleaned, result.kept, result.size].join());
    Assert.areEqual([`${first}.bin`, "more.txt", `${refused}.bin`].sort().join(), [...host.trash.asked].sort().join());
    Assert.isTrue(existsSync(join(host.context.chatScratch.pathOf(used), `${used}.bin`)));
  }

  @TestMethod
  public async keepsAChatUsedWhileTheQuestionIsOpenThoughTheTotalCannotFitWithoutIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatId = await ScratchRulesServiceTests.chatAsync(host, 9, ScratchRulesServiceTests.gigabyte + 1);
    await host.scratchRules.saveAsync(new ScratchRules(false, 30, true, 1, false));
    const asked = new ScratchRulesRunParams(await host.scratchRules.planAsync());
    await ScratchRulesServiceTests.sendAsync(host, chatId);
    await host.engine.waitForIdle();

    const result = await host.scratchRules.runAsync(asked);
    const isKept = existsSync(join(host.context.chatScratch.pathOf(chatId), `${chatId}.bin`));
    const again = await host.scratchRules.runAsync(new ScratchRulesRunParams(await host.scratchRules.planAsync()));

    Assert.areEqual(chatId, asked.chats.map(t => t.chatId).join());
    Assert.areEqual("0,0,0", [result.cleaned, result.kept, result.size].join());
    Assert.isTrue(isKept);
    Assert.areEqual(1, again.cleaned);
  }

  @TestMethod
  public async keepsAChatThatComesIntoUseOrIsDeletedRightBeforeItsCleaning(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const used = await ScratchRulesServiceTests.chatAsync(host, 50, 1);
    const deleted = await ScratchRulesServiceTests.chatAsync(host, 40, 2);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const cleanAsync = host.scratch.cleanAsync.bind(host.scratch);
    mock.method(host.scratch, "cleanAsync", async (params: ChatScratchCleanParams) => {
      if (params.chatId === used)
        await host.context.scratchActivity.enterAsync(used);
      else
        await host.chats.deleteAsync(new ChatIdParams(deleted));
      return await cleanAsync(params);
    });

    const result = await host.scratchRules.runAsync(await ScratchRulesServiceTests.askAsync(host, used, deleted));

    Assert.areEqual("0,2,0", [result.cleaned, result.kept, result.size].join());
    Assert.areEqual(0, host.trash.asked.length);
    Assert.isTrue(existsSync(join(host.context.chatScratch.pathOf(used), `${used}.bin`)));
  }

  @TestMethod
  public async cleansTheNextChatWhenWhatTheTrashRefusedCannotBeCounted(): Promise<void> {
    for (const code of [ErrorCode.Unavailable, ErrorCode.NotFound]) {
      await using host = await CoreHost.createAsync();
      const refused = await ScratchRulesServiceTests.chatAsync(host, 42, 5);
      const next = await ScratchRulesServiceTests.chatAsync(host, 41, 7);
      await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
      host.trash.refused.add(`${refused}.bin`);
      const asked = await ScratchRulesServiceTests.askAsync(host, refused, next);
      const measureAsync = host.scratch.measureAsync.bind(host.scratch);
      mock.method(host.scratch, "measureAsync", async (params: ChatScratchMeasureParams, signal?: AbortSignal) => {
        if (params.chatId === refused && host.trash.asked.includes(`${refused}.bin`))
          throw new ServiceException(code, Resources.scratchCountStuck, []);
        return await measureAsync(params, signal);
      });

      const result = await host.scratchRules.runAsync(asked);

      Assert.areEqual(`${code} 1,1,7`, `${code} ${[result.cleaned, result.kept, result.size].join()}`);
      Assert.areEqual(`${refused}.bin,${next}.bin`, host.trash.asked.join());
    }
  }

  @TestMethod
  public async passesOnAFailureThatIsNoRefusal(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const chatId = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const asked = await ScratchRulesServiceTests.askAsync(host, chatId);
    mock.method(host.scratch, "readAsync", () => Promise.reject(new RangeError("other")));

    await Assert.throwsAsync(() => host.scratchRules.runAsync(asked), RangeError);
  }

  @TestMethod
  public async followsTheRulesOnceADayAndOnlyWhileAutomatic(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const stop = new AbortController();
    const done = host.scratchRules.followAsync(stop.signal);
    const asked: number[] = [];

    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesStartWait);
    asked.push(host.trash.asked.length);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, true));
    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesCheckWait);
    asked.push(host.trash.asked.length);
    const second = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesCheckWait);
    asked.push(host.trash.asked.length);
    host.timer.jump(Resources.millisecondsPerDay);
    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesCheckWait);
    asked.push(host.trash.asked.length);
    stop.abort();
    await done;

    Assert.areEqual("0,1,1,2", asked.join());
    Assert.areEqual([first, second].map(t => `${t}.bin`).join(), host.trash.asked.join());
    Assert.areEqual(2, host.log.lines.filter(t => t.includes(Resources.formatScratchRulesFollowed(1, 0))).length);
  }

  @TestMethod
  public async stopsARoundOnceItIsNoLongerAutomaticAndLeavesWhatTheRulesNoLongerChoose(): Promise<void> {
    await ScratchRulesServiceTests.expectMovedAsync(1, new ScratchRules(true, 30, false, 1, false));
    await ScratchRulesServiceTests.expectMovedAsync(2, new ScratchRules(true, 45, false, 1, true));
  }

  @TestMethod
  public async movesNothingMoreOnceTheAppCloses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 50, 5);
    await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, true));
    const stop = new AbortController();
    host.trash.onMove = () => {
      stop.abort();
      return Promise.resolve();
    };

    const done = host.scratchRules.followAsync(stop.signal);
    await ScratchRulesServiceTests.dueAsync(host, Resources.scratchRulesStartWait);
    host.timer.advance(Resources.scratchRulesStartWait);
    await done;

    Assert.areEqual(`${first}.bin`, host.trash.asked.join());
    Assert.isFalse(host.log.lines.some(t => t.includes(Resources.formatScratchRulesFailed("AbortError"))));
  }

  @TestMethod
  public async movesNothingWhileItIsAutomaticWithNoRuleChosen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ScratchRulesServiceTests.chatAsync(host, 400, 5);
    await host.scratchRules.saveAsync(new ScratchRules(false, 30, false, 1, true));

    await ScratchRulesServiceTests.roundAsync(host);

    Assert.areEqual(0, host.trash.asked.length);
    Assert.isFalse(host.log.lines.some(t => t.includes(Resources.formatScratchRulesFollowed(0, 0))));
  }

  @TestMethod
  public async cleansTheNextChatInPlaceOfOneInUseOrRefusedWhileTheTotalIsOverTheLimit(): Promise<void> {
    for (const kind of ["command", "owed", "user", "refused"]) {
      await using host = await CoreHost.createAsync();
      const oldest = await ScratchRulesServiceTests.chatAsync(host, 50, ScratchRulesServiceTests.gigabyte);
      const next = await ScratchRulesServiceTests.chatAsync(host, 40, ScratchRulesServiceTests.gigabyte);
      await ScratchRulesServiceTests.chatAsync(host, 30, ScratchRulesServiceTests.gigabyte);
      await ScratchRulesServiceTests.occupyAsync(host, oldest, kind);
      await ScratchRulesServiceTests.useAsync(host, oldest, 50);
      await host.scratchRules.saveAsync(new ScratchRules(false, 1, true, 2, true));
      const plan = await ScratchRulesServiceTests.planAsync(host);

      await ScratchRulesServiceTests.roundAsync(host);

      Assert.areEqual(`${kind} ${kind === "refused" ? oldest : next}:${ScratchRulesServiceTests.gigabyte}`, `${kind} ${plan}`);
      Assert.areEqual(`${kind} ${kind === "refused" ? `${oldest}.bin,` : ""}${next}.bin`, `${kind} ${host.trash.asked.join()}`);
      Assert.isTrue(existsSync(join(host.context.chatScratch.pathOf(oldest), `${oldest}.bin`)));
    }
  }

  @TestMethod
  public async leavesAnOldChatAloneThatGotAMessageToday(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const used = await ScratchRulesServiceTests.chatAsync(host, 90, ScratchRulesServiceTests.gigabyte);
    const other = await ScratchRulesServiceTests.chatAsync(host, 3, ScratchRulesServiceTests.gigabyte);
    await ScratchRulesServiceTests.sendAsync(host, used);
    await host.engine.waitForIdle();
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, false));
    const unused = await ScratchRulesServiceTests.planAsync(host);
    await host.scratchRules.saveAsync(new ScratchRules(false, 30, true, 1, false));
    const total = await ScratchRulesServiceTests.planAsync(host);

    Assert.areEqual("", unused);
    Assert.areEqual(`${other}:${ScratchRulesServiceTests.gigabyte}`, total);
  }

  @TestMethod
  public async logsAFailedRoundAndGoesOnWithTheNext(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, true));
    const failing = mock.method(host.scratch, "measureAsync", () => Promise.reject(new RangeError("other")));
    const stop = new AbortController();
    const done = host.scratchRules.followAsync(stop.signal);

    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesStartWait);
    failing.mock.restore();
    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesCheckWait);
    stop.abort();
    await done;

    Assert.areEqual(1, host.log.lines.filter(t => t.includes(Resources.formatScratchRulesFailed("RangeError"))).length);
    Assert.areEqual(1, host.trash.asked.length);
  }

  @TestMethod
  public async knowsNoneOfItsMethodsWithoutTheService(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const without = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine, host.teammates);

    for (const method of [MethodName.ScratchRulesRead, MethodName.ScratchRulesSave, MethodName.ScratchRulesPlan, MethodName.ScratchRulesRun])
      Assert.areEqual("UnknownMethod", (await without.dispatch(new Request("r", method, null))).info?.name);
  }

  private static async expectMovedAsync(moved: number, changed: ScratchRules): Promise<void> {
    await using host = await CoreHost.createAsync();
    const first = await ScratchRulesServiceTests.chatAsync(host, 50, 5);
    const second = await ScratchRulesServiceTests.chatAsync(host, 48, 5);
    const third = await ScratchRulesServiceTests.chatAsync(host, 40, 5);
    await host.scratchRules.saveAsync(new ScratchRules(true, 30, false, 1, true));
    host.trash.onMove = async name => {
      if (name === `${first}.bin`)
        await host.scratchRules.saveAsync(changed);
    };

    await ScratchRulesServiceTests.roundAsync(host);

    Assert.areEqual([first, second, third].slice(0, moved).map(t => `${t}.bin`).join(), host.trash.asked.join());
  }

  private static async askAsync(host: CoreHost, ...chatIds: readonly string[]): Promise<ScratchRulesRunParams> {
    const chats: ChatScratchSize[] = [];
    for (const chatId of chatIds)
      chats.push(new ChatScratchSize(chatId, null, await host.scratch.findLastUseAsync(chatId) ?? new Date(0).toISOString()));
    return new ScratchRulesRunParams(chats);
  }

  private static async chatAsync(host: CoreHost, days: number, size: number): Promise<string> {
    if (host.timer.now() === 0)
      host.timer.jump(Date.now());
    const { id } = await host.chats.createAsync(new ChatCreateParams(null, null));
    const file = join(host.context.chatScratch.prepare(id), `${id}.bin`);
    writeFileSync(file, "");
    truncateSync(file, size);
    await ScratchRulesServiceTests.useAsync(host, id, days);
    return id;
  }

  private static async useAsync(host: CoreHost, chatId: string, days: number): Promise<void> {
    const usedAt = new Date(host.timer.now() - days * Resources.millisecondsPerDay).toISOString();
    await host.context.database.connection.executeAsync(
      new SqlQuery("UPDATE chats SET json = json_set(json, '$.createdAt', ?), createdAt = ? WHERE id = ?", [usedAt, usedAt, chatId]));
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE messages SET updatedAt = ? WHERE chatId = ?", [usedAt, chatId]));
  }

  private static async sendAsync(host: CoreHost, chatId: string): Promise<void> {
    await host.engine.sendAsync(await host.askAsync(new MessageSendParams(chatId, "Go", null, null),
      new RequestedSettings("fake", null, null), (await host.providerOfAsync()).id));
  }

  private static async occupyAsync(host: CoreHost, chatId: string, kind: string): Promise<void> {
    if (kind === "refused") {
      host.trash.refused.add(`${chatId}.bin`);
      return;
    }
    if (kind === "user") {
      await host.context.scratchActivity.enterAsync(chatId);
      return;
    }
    host.adapter.holdTurn = async (request: TurnRequest): Promise<void> => {
      const token = SenderEnvironment.read(request.environment);
      if (kind === "command" && host.commands.started.length === 0 && !Object.isNull(token))
        await host.engine.startCommandAsync(new CommandStartParams(token, "npm start", "Start the server"));
    };
    await ScratchRulesServiceTests.sendAsync(host, chatId);
    await host.engine.waitForIdle();
    if (kind === "owed")
      host.adapter.lastListener?.onWakeOwed?.("item-1");
  }

  private static async roundAsync(host: CoreHost): Promise<void> {
    const stop = new AbortController();
    const done = host.scratchRules.followAsync(stop.signal);
    await ScratchRulesServiceTests.passAsync(host, Resources.scratchRulesStartWait);
    stop.abort();
    await done;
  }

  private static async planAsync(host: CoreHost): Promise<string> {
    const plan = await ScratchRulesServiceTests.answerAsync(host, MethodName.ScratchRulesPlan);
    return Array.isArray(plan) ? plan.map(t => ChatScratchSize.fromJson(t)).map(t => `${t.chatId}:${t.size}`).join() : "none";
  }

  private static async answerAsync(host: CoreHost, method: MethodName, payload: unknown = null): Promise<unknown> {
    const response = await host.dispatcher.dispatch(new Request("r", method, JsonReader.toJsonValue(payload)));
    Assert.isFalse(response.hasErrors);
    return response.payload;
  }

  private static async dueAsync(host: CoreHost, milliseconds: number): Promise<void> {
    while (host.timer.pendingWithin(milliseconds) === 0)
      await new Promise<void>(resolve => setImmediate(resolve));
  }

  private static async passAsync(host: CoreHost, milliseconds: number): Promise<void> {
    await ScratchRulesServiceTests.dueAsync(host, milliseconds);
    const { begun } = host.timer;
    host.timer.advance(milliseconds);
    while (host.timer.begun === begun)
      await new Promise<void>(resolve => setImmediate(resolve));
  }
}
