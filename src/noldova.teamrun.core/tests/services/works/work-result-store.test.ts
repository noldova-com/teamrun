/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import {
  ChatIdParams, CheckedRun, CheckedRunState, CreatedPullRequest, EventName, MethodName, MissingPullRequests, PullRequestEndParams, PullRequestsOpenParams,
  Request, WindowFocusedParams, WorkCheck, WorkCheckState, WorkClearParams, WorkOutcome
} from "@noldova/teamrun.protocol";

import { CheckedChat } from "../../fixtures/checked-chat.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { Works } from "../../fixtures/works.fixture.js";

@TestClass
export class WorkResultStoreTests {
  private static readonly day: number = 24 * 60 * 60 * 1000;
  private static readonly minute: number = 60 * 1000;
  private static readonly mergedAt: string = "2026-12-30T09:00:00.000Z";

  @TestMethod
  public async listsAMergedPullRequestOnceAndAsksForItsEndOnlyWhileItCountsAsOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await WorkResultStoreTests.openAsync(host, id, 8);

    const listed = await WorkResultStoreTests.leftAsync(host, 7, 8, 99);
    const left = await WorkResultStoreTests.leftAsync(host, 8);
    const elsewhere = await WorkResultStoreTests.leftOfAsync(host, "noldova-com/site");
    const told = host.listener.count(EventName.WorksChanged);
    await WorkResultStoreTests.endAsync(host, 7);
    await works.restAsync();
    const tells = host.listener.count(EventName.WorksChanged) - told;
    const again = await WorkResultStoreTests.leftAsync(host, 8);
    await WorkResultStoreTests.endAsync(host, 7);
    await WorkResultStoreTests.endAsync(host, 99);
    const { results } = await works.service.listAsync();

    Assert.areEqual(JSON.stringify(["", "7", "", ""]), JSON.stringify([listed, left, elsewhere, again]));
    Assert.areEqual(1, tells);
    Assert.areEqual(JSON.stringify([{ id: WorkResultStoreTests.urlOf(7), outcome: "Merged", points: 0, text: "Change 7", chatId: id, messageId: null,
      teammateId: null, endedAt: WorkResultStoreTests.mergedAt, isCommandFailed: false }]), JSON.stringify(results.map(t => t.toJson())));
  }

  @TestMethod
  public async listsNoPullRequestThatWasClosedWithoutAMergeAndFollowsItAgainOnceItIsReopened(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);

    await WorkResultStoreTests.endAsync(host, 7, null);
    const closed = [(await works.service.listAsync()).results.length, await WorkResultStoreTests.leftAsync(host)];
    await WorkResultStoreTests.leftAsync(host, 7);
    const reopened = await WorkResultStoreTests.leftAsync(host);

    Assert.areEqual(JSON.stringify([0, ""]), JSON.stringify(closed));
    Assert.areEqual("7", reopened);
  }

  @TestMethod
  public async asksNothingAboutPullRequestsFromBeforeTheUpdateUntilTheyAreSeenOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE createdPullRequests SET isOpen = 0"));

    const before = await WorkResultStoreTests.leftAsync(host);
    await WorkResultStoreTests.leftAsync(host, 7);

    Assert.areEqual("", before);
    Assert.areEqual("7", await WorkResultStoreTests.leftAsync(host));
  }

  @TestMethod
  public async listsTheMergeOfAPullRequestOnlyWhenItCountedAsOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE createdPullRequests SET isOpen = 0"));

    await WorkResultStoreTests.endAsync(host, 7);
    const before = (await works.service.listAsync()).results.length;
    await WorkResultStoreTests.sightedAsync(host, 7);
    await WorkResultStoreTests.endAsync(host, 7);

    Assert.areEqual(0, before);
    Assert.areEqual(1, (await works.service.listAsync()).results.length);
  }

  @TestMethod
  public async remembersWhatAPartOfAListShowsOpenAndTakesOnlyFromAWholeOneThatAPullRequestIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await WorkResultStoreTests.openAsync(host, id, 8);
    await host.context.database.connection.executeAsync(new SqlQuery("UPDATE createdPullRequests SET isOpen = 0"));

    const told = [await WorkResultStoreTests.sightedAsync(host, 7), await WorkResultStoreTests.sightedAsync(host, 99)];

    Assert.areEqual("0,0", told.join());
    Assert.areEqual("7", await WorkResultStoreTests.leftAsync(host, 99));
  }

  @TestMethod
  public async givesAMissingPullRequestAgainOnlyWhenItsHalfHourIsOverAndANewlyMissingOneAtOnce(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await WorkResultStoreTests.openAsync(host, id, 8);
    const noteAsync = async (minute: number, numbers: readonly number[], isWhole: boolean, lookedUp: readonly number[] = []): Promise<string> => {
      const { missing } = await host.context.database.connection.runInTransactionAsync(t => host.context.branchPushes.noteOpenAsync(
        new PullRequestsOpenParams("github.com", "noldova-com/app", numbers, isWhole, lookedUp), minute * WorkResultStoreTests.minute, t));
      const next = Object.isNull(missing.nextAt) ? "" : Date.parse(missing.nextAt) / WorkResultStoreTests.minute;
      return `${missing.pullRequests.map(t => t.number).join("+")} ${next}`;
    };
    await noteAsync(0, [7, 8], false);

    const first = await noteAsync(0, [8], true);
    await noteAsync(0, [7], false, [7]);
    await noteAsync(5, [7], false);
    const early = await noteAsync(10, [], true);
    await noteAsync(10, [], false, [8]);
    const waiting = await noteAsync(29, [], true);
    const due = await noteAsync(30, [], true);
    await noteAsync(30, [7], false, [7]);
    await noteAsync(31, [7], true);
    const back = await noteAsync(32, [], true);

    Assert.areEqual(JSON.stringify(["7 ", "8 30", " 30", "7 40", "7 40"]), JSON.stringify([first, early, waiting, due, back]));
  }

  @TestMethod
  public async tellsOnceThatAPullRequestIsOpenAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await WorkResultStoreTests.sightedAsync(host, 7);
    await WorkResultStoreTests.endAsync(host, 7, null);
    const told = host.listener.count(EventName.PullRequestReopened);

    await WorkResultStoreTests.sightedAsync(host, 99);
    const other = host.listener.count(EventName.PullRequestReopened) - told;
    await WorkResultStoreTests.sightedAsync(host, 7);
    await WorkResultStoreTests.sightedAsync(host, 7);

    Assert.areEqual("0,1", [other, host.listener.count(EventName.PullRequestReopened) - told].join());
  }

  @TestMethod
  public async takesNoCloseOlderThanASightingButAMergeAndANewerClose(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    for (const number of [7, 8])
      await WorkResultStoreTests.openAsync(host, id, number);
    const { sightings } = await WorkResultStoreTests.missingAsync(host);
    await WorkResultStoreTests.sightedAsync(host, 7, 8);
    const told = host.listener.count(EventName.PullRequestReopened);

    await WorkResultStoreTests.endAsync(host, 7, null, sightings);
    await WorkResultStoreTests.endAsync(host, 8, WorkResultStoreTests.mergedAt, sightings);
    const tells = host.listener.count(EventName.PullRequestReopened) - told;
    const later = await WorkResultStoreTests.missingAsync(host);
    await WorkResultStoreTests.endAsync(host, 7, null, later.sightings);

    Assert.areEqual("7", later.pullRequests.map(t => t.number).join());
    Assert.areEqual(1, tells);
    Assert.areEqual("", await WorkResultStoreTests.leftAsync(host));
    Assert.areEqual("Change 8", (await works.service.listAsync()).results.map(t => t.text).join());
  }

  @TestMethod
  public async takesNoCloseOfAnEarlierTimeOnceThePullRequestIsOpenAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    const { sightings } = await WorkResultStoreTests.missingAsync(host);
    await WorkResultStoreTests.endAsync(host, 7, null, sightings);
    await WorkResultStoreTests.sightedAsync(host, 7);

    await WorkResultStoreTests.endAsync(host, 7, null, sightings);

    Assert.areEqual("7", await WorkResultStoreTests.leftAsync(host));
  }

  @TestMethod
  public async listsTheRepositoryOfAChatsPullRequestAmongThePushedOnesWhileItIsOpen(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    const listAsync = async (): Promise<string> => (await host.context.branchPushes.listRepositoriesAsync()).map(t => `${t.host} ${t.path}`).join();

    const open = await listAsync();
    await WorkResultStoreTests.endAsync(host, 7, null);

    Assert.areEqual("github.com noldova-com/app", open);
    Assert.areEqual("", await listAsync());
  }

  @TestMethod
  public async givesAPullRequestOfTwoChatsOneRowInTheChatThatOpenedItFirstWithItsTeammate(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [first, second] = [await host.createChatAsync(), await host.createChatAsync()];
    const teammate = await PushRecording.teammateAsync(host, "Bob");
    await WorkResultStoreTests.openAsync(host, second.id, 7, "2026-12-30T08:02:00.000Z");
    await WorkResultStoreTests.openAsync(host, first.id, 7, "2026-12-30T08:01:00.000Z", teammate.id);

    const left = await WorkResultStoreTests.leftAsync(host);
    await WorkResultStoreTests.endAsync(host, 7);
    const { results } = await works.service.listAsync();
    await host.chats.deleteAsync(new ChatIdParams(first.id));
    const later = (await works.service.listAsync()).results;

    Assert.areEqual("7", left);
    Assert.areEqual(JSON.stringify([[first.id, teammate.id]]), JSON.stringify(results.map(t => [t.chatId, t.teammateId])));
    Assert.areEqual(0, later.length);
  }

  @TestMethod
  public async takesOutWhatThePersonSeesAndClears(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [seen, later, cleared] = [await host.createChatAsync(), await host.createChatAsync(), await host.createChatAsync()];
    await WorkResultStoreTests.openAsync(host, seen.id, 1);
    await WorkResultStoreTests.openAsync(host, later.id, 2);
    await WorkResultStoreTests.openAsync(host, cleared.id, 3);
    host.windows.focus(new WindowFocusedParams("w", seen.id, true, [seen.id]));
    await works.restAsync();
    const listAsync = async (): Promise<string> => (await works.service.listAsync()).results.map(t => t.text).toSorted().join();

    for (const number of [1, 2, 3])
      await WorkResultStoreTests.endAsync(host, number);
    await works.restAsync();
    const merged = await listAsync();
    host.windows.focus(new WindowFocusedParams("w", later.id, true, [later.id]));
    await works.restAsync();
    const left = await listAsync();
    const told = host.listener.count(EventName.WorksChanged);
    await works.service.clearAsync(new WorkClearParams([], [WorkResultStoreTests.urlOf(3)]));
    await works.service.clearAsync(new WorkClearParams([], [WorkResultStoreTests.urlOf(3), "gone"]));

    Assert.areEqual("Change 2,Change 3", merged);
    Assert.areEqual("Change 3", left);
    Assert.areEqual("", await listAsync());
    Assert.areEqual(1, host.listener.count(EventName.WorksChanged) - told);
  }

  @TestMethod
  public async listsAMergeToldAgainOnlyOnceAndTellsNoWindowAnew(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    await WorkResultStoreTests.openAsync(host, id, 7);
    await WorkResultStoreTests.endAsync(host, 7);
    await works.restAsync();
    const told = host.listener.count(EventName.WorksChanged);

    await WorkResultStoreTests.sightedAsync(host, 7);
    await WorkResultStoreTests.endAsync(host, 7);
    await works.restAsync();

    Assert.areEqual("Change 7", (await works.service.listAsync()).results.map(t => t.text).join());
    Assert.areEqual(0, host.listener.count(EventName.WorksChanged) - told);
  }

  @TestMethod
  public async keepsWhatAVisitFoundWhenItCannotBeReadAndTakesItOutAtTheNextVisit(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [visited, other] = [await host.createChatAsync(), await host.createChatAsync()];
    await WorkResultStoreTests.openAsync(host, visited.id, 7);
    await WorkResultStoreTests.endAsync(host, 7);
    await works.restAsync();
    const listShownInAsync = host.context.workResults.listShownInAsync.bind(host.context.workResults);
    host.context.workResults.listShownInAsync = () => Promise.reject(new TypeError("Fixture broke"));

    host.windows.focus(new WindowFocusedParams("w", visited.id, true, [visited.id]));
    await works.restAsync();
    const kept = (await works.service.listAsync()).results.length;
    host.context.workResults.listShownInAsync = listShownInAsync;
    host.windows.focus(new WindowFocusedParams("w", other.id, true, [other.id]));
    host.windows.focus(new WindowFocusedParams("w", visited.id, true, [visited.id]));
    await works.restAsync();

    Assert.areEqual(1, kept);
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Finished work couldn't be saved: ")), host.log.lines.join("; "));
    Assert.areEqual(0, (await works.service.listAsync()).results.length);
  }

  @TestMethod
  public async takesOutWhatWasThereAtAVisitAndCameDuringItButNotWhatCameAfterEvenWhenTheVisitIsNotedLater(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const [visited, other] = [await host.createChatAsync(), await host.createChatAsync()];
    for (const number of [1, 2, 3])
      await WorkResultStoreTests.openAsync(host, visited.id, number);
    await WorkResultStoreTests.endAsync(host, 1);
    await works.restAsync();
    const listShownInAsync = host.context.works.listShownInAsync.bind(host.context.works);
    const gate = Promise.withResolvers<void>();
    host.context.works.listShownInAsync = async chatId => {
      await gate.promise;
      return listShownInAsync(chatId);
    };

    host.windows.focus(new WindowFocusedParams("w", visited.id, true, [visited.id]));
    await WorkResultStoreTests.endAsync(host, 2);
    host.windows.focus(new WindowFocusedParams("w", other.id, true, [other.id]));
    await WorkResultStoreTests.endAsync(host, 3);
    gate.resolve();
    await works.restAsync();

    Assert.areEqual("Change 3", (await works.service.listAsync()).results.map(t => t.text).join());
  }

  @TestMethod
  public async keepsTheNewestHundredOfTheLastTwoWeeks(): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const now = works.timer.now();
    await host.context.database.connection.executeAsync(new SqlQuery("INSERT INTO workResults (id, chatId, outcome, points, text, endedAt) "
      + "WITH RECURSIVE rows (value) AS (SELECT 1 UNION ALL SELECT value + 1 FROM rows WHERE value < 120) "
      + "SELECT 'm' || value, ?, 'Merged', 0, '', strftime('%Y-%m-%dT%H:%M:%fZ', ? / 1000.0 - value, 'unixepoch') FROM rows", [id, now]));
    await WorkResultStoreTests.openAsync(host, id, 1);
    await WorkResultStoreTests.openAsync(host, id, 2);

    await WorkResultStoreTests.endAsync(host, 1, new Date(now - 15 * WorkResultStoreTests.day).toISOString());
    await WorkResultStoreTests.endAsync(host, 2, new Date(now).toISOString());
    await works.restAsync();
    const { results } = await works.service.listAsync();
    works.timer.jump(15 * WorkResultStoreTests.day);

    Assert.areEqual(JSON.stringify([100, WorkResultStoreTests.urlOf(2), "m99"]), JSON.stringify([results.length, results.at(0)?.id, results.at(-1)?.id]));
    Assert.areEqual(0, (await works.service.listAsync()).results.length);
  }

  @TestMethod
  public async listsTheEndOfACheckUntilTheWorkIsAcceptedCheckedAgainOrSentBack(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    await using works = new Works(host);
    const work = await CheckedChat.createAsync(host);
    work.answer([CheckedChat.fault], [CheckedChat.fault], []);
    const reply = await work.replyAsync();
    const listAsync = async (): Promise<string> => (await works.service.listAsync()).results
      .map(t => `${t.outcome} ${t.points} ${t.text} ${t.messageId === reply.id} ${t.chatId === work.chat.id} ${t.teammateId === work.checker.id}`).join(";");

    await work.checkAsync(reply);
    const found = await listAsync();
    work.write({ "src/cart.ts": "other\n" });
    await work.checkAsync(reply);
    const again = await listAsync();
    await work.acceptAsync(reply);
    const accepted = await listAsync();

    Assert.areEqual("Checked 1 The cart keeps its items. true true true", found);
    Assert.areEqual("Checked 0 The cart keeps its items. true true true", again);
    Assert.areEqual("", accepted);
    await host.engine.shutdown();
  }

  @TestMethod
  @TestData("Passed", false)
  @TestData("None", false)
  @TestData("Failed", true)
  public async saysOfAFinishedCheckWhetherACommandFailed(state: string, expected: boolean): Promise<void> {
    await using host = await CoreHost.createAsync();
    await using works = new Works(host);
    const { id } = await host.createChatAsync();
    const runs = Object.values(CheckedRunState).filter(t => t === state).map(t => new CheckedRun("Unit tests", t, ""));
    const check = new WorkCheck(id, "r1", "t1", "Bob", "Fake", "Ada", WorkCheckState.Done, new Date(works.timer.now()).toISOString()).with({ runs });

    await host.context.database.connection.runInTransactionAsync(t => host.context.workResults.keepCheckAsync(check, t));
    const { results } = await works.service.listAsync();

    Assert.areEqual(JSON.stringify([["Checked", expected]]), JSON.stringify(results.map(t => [t.outcome, t.isCommandFailed])));
  }

  @TestMethod
  public async saysThatACheckFailedAndForgetsItWhenTheWorkIsSentBack(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    await using works = new Works(host);
    const work = await CheckedChat.createAsync(host);
    work.answer([]);
    const reply = await work.replyAsync();
    work.other.failWith = new TypeError("Fixture broke");

    const check = await work.checkAsync(reply);
    const { results } = await works.service.listAsync();
    const told = host.listener.count(EventName.WorksChanged);
    await work.sendBackAsync(reply);
    await host.engine.waitForIdle();

    Assert.areEqual(JSON.stringify([[WorkOutcome.CheckFailed, check.step]]), JSON.stringify(results.map(t => [t.outcome, t.text])));
    Assert.areEqual(0, (await works.service.listAsync()).results.length);
    Assert.isTrue(host.listener.count(EventName.WorksChanged) > told);
    await host.engine.shutdown();
  }

  @TestMethod
  public async listsAFailedCheckByTheTimeItFailed(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    await using works = new Works(host);
    const work = await CheckedChat.createAsync(host);
    await WorkResultStoreTests.openAsync(host, work.chat.id, 7);
    const reply = await work.replyAsync();
    let mergedAt = "";
    work.other.holdTurn = async () => {
      mergedAt = await WorkResultStoreTests.laterAsync((await work.checkOfAsync(reply)).at);
      await WorkResultStoreTests.endAsync(host, 7, mergedAt);
      await WorkResultStoreTests.laterAsync(mergedAt);
      throw new TypeError("Fixture broke");
    };

    const check = await work.checkAsync(reply);
    const { results } = await works.service.listAsync();

    Assert.areEqual("CheckFailed,Merged", results.map(t => t.outcome).join());
    Assert.areEqual(check.at, results[0]?.endedAt);
    Assert.isTrue(check.at > mergedAt);
    await host.engine.shutdown();
  }

  private static urlOf(number: number): string {
    return `https://github.com/noldova-com/app/pull/${number}`;
  }

  private static async openAsync(host: CoreHost, chatId: string, number: number, at: string = "2026-12-30T08:00:00.000Z",
    teammateId: string | null = null): Promise<void> {
    await host.chats.recordPullRequestAsync(new CreatedPullRequest(chatId, "github.com", "noldova-com/app", number, `b${number}`,
      WorkResultStoreTests.urlOf(number), at), teammateId);
  }

  private static leftAsync(host: CoreHost, ...numbers: readonly number[]): Promise<string> {
    return WorkResultStoreTests.leftOfAsync(host, "noldova-com/app", ...numbers);
  }

  private static async leftOfAsync(host: CoreHost, path: string, ...numbers: readonly number[]): Promise<string> {
    const params = new PullRequestsOpenParams("github.com", path, numbers, true);
    const response = await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestsOpen, params.toJson()));
    return MissingPullRequests.fromJson(response.payload).pullRequests.map(t => t.number).join();
  }

  private static async missingAsync(host: CoreHost): Promise<MissingPullRequests> {
    const params = new PullRequestsOpenParams("github.com", "noldova-com/app", [], true);
    return MissingPullRequests.fromJson((await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestsOpen, params.toJson()))).payload);
  }

  private static async sightedAsync(host: CoreHost, ...numbers: readonly number[]): Promise<number> {
    const params = new PullRequestsOpenParams("github.com", "noldova-com/app", numbers, false);
    const response = await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestsOpen, params.toJson()));
    return MissingPullRequests.fromJson(response.payload).pullRequests.length;
  }

  private static async laterAsync(at: string): Promise<string> {
    while (new Date().toISOString() <= at)
      await setImmediate();
    return new Date().toISOString();
  }

  private static async endAsync(host: CoreHost, number: number, mergedAt: string | null = WorkResultStoreTests.mergedAt,
    sightings: number | null = null): Promise<void> {
    await host.dispatcher.dispatch(new Request("1", MethodName.PullRequestEnd,
      new PullRequestEndParams(WorkResultStoreTests.urlOf(number), `Change ${number}`, mergedAt, sightings).toJson()));
  }
}
