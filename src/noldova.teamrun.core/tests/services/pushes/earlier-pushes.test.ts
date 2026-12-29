/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { renameSync, utimesSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { EarlierPushes, PushLogReader, Resources } from "@noldova/teamrun.core";
import { type Chat, ChatIdParams } from "@noldova/teamrun.protocol";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakePushRemotes } from "../../fixtures/fake-push-remotes.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";
import { PushRecording } from "../../fixtures/push-recording.fixture.js";
import { PushedClone } from "../../fixtures/pushed-clone.fixture.js";
import { RecordedRests } from "../../fixtures/recorded-rests.fixture.js";
import { SecondConnectionReader } from "../../fixtures/second-connection-reader.fixture.js";
import { StoppingTimer } from "../../fixtures/stopping-timer.fixture.js";

class FirstRest extends RecordedRests {
  private readonly act: () => void;

  public constructor(act: () => void) {
    super();
    this.act = act;
  }

  public override async delayAsync(milliseconds: number): Promise<void> {
    if (this.events.length === 0)
      this.act();
    await super.delayAsync(milliseconds);
  }
}

@TestClass
export class EarlierPushesTests {
  @TestMethod
  public async readsEarlierRepliesInStepsAndGoesOnWhereItStoodAfterARestart(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const names = ["b1", "b2", "b3", "b4"];
    for (const name of names)
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    await PushRecording.askAsync(host, chat, "Look", null, PushRecording.ended("ls", "a"));
    const remotes = new FakePushRemotes();
    remotes.isReady = false;
    const recorder = PushRecording.recorderOf(host, remotes);
    const stop = new AbortController();

    await new EarlierPushes(host.context, recorder, remotes, host.log, undefined, new StoppingTimer(remotes, stop)).runAsync(stop.signal);
    const first = await PushRecording.pushesAsync(host);
    await new EarlierPushes(host.context, recorder, remotes, host.log, undefined, new RecordedRests()).runAsync(new AbortController().signal);
    const owed = await host.context.database.connection.queryAsync(new SqlQuery("SELECT position FROM earlierPushes"));

    Assert.isTrue(first.startsWith("noldova-com/app:b1,noldova-com/app:b2") && !first.includes("b4"), first);
    Assert.areEqual(names.map(t => `noldova-com/app:${t}`).join(), await PushRecording.pushesAsync(host));
    Assert.areEqual(0, owed.length);
  }

  @TestMethod
  @TestData(1)
  @TestData(2)
  public async leavesItsPlaceAsItWasWhenTheAppClosesDuringAReadAndGoesOnFromThereAtTheNextStart(closingRead: number): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [push, pushElsewhere] = [await EarlierPushesTests.pusherAsync(host, "alpha"), await EarlierPushesTests.pusherAsync(host, "beta")];
    await push("b1");
    const chat = await push("b2");
    await PushRecording.askAsync(host, chat, "Look", null, PushRecording.ended("ls", "a"));
    await pushElsewhere("b3");
    const ids = await PushRecording.messageIdsAsync(host);
    const remotes = new FakePushRemotes();
    const recorder = PushRecording.recorderOf(host, remotes);
    const stop = new AbortController();
    const before: string[] = [];
    await using closing = new SecondConnectionReader(host.directory.path, async () => {
      before.push(await EarlierPushesTests.placeAsync(host));
      if (before.length === closingRead)
        stop.abort();
    });
    await using resumed = new SecondConnectionReader(host.directory.path);

    await new EarlierPushes(host.context, recorder, remotes, host.log, closing, new RecordedRests()).runAsync(stop.signal);
    const stopped = [await EarlierPushesTests.placeAsync(host), await PushRecording.pushesAsync(host)];
    await new EarlierPushes(host.context, recorder, remotes, host.log, resumed, new RecordedRests()).runAsync(new AbortController().signal);

    const isFirst = closingRead === 1;
    Assert.areEqual(isFirst ? "" : Listed.at(ids, 4), Listed.at(before, -1));
    Assert.areEqual([Listed.at(before, -1), isFirst ? "" : "noldova-com/app:b1,noldova-com/app:b2"].join("|"), stopped.join("|"));
    Assert.areEqual((isFirst ? ids : ids.slice(5)).join(), resumed.batches.flat().map(t => t.readString("id")).join());
    Assert.areEqual("noldova-com/app:b1,noldova-com/app:b2,noldova-com/app:b3", await PushRecording.pushesAsync(host));
    Assert.areEqual("none", await EarlierPushesTests.placeAsync(host));
    Assert.isFalse(host.log.lines.some(t => t.startsWith("Reading the pushes of earlier replies stopped")), host.log.lines.join("\n"));
  }

  @TestMethod
  public async readsEachEarlierReplyOnceWithTheReaderItWasGivenWhileChatsAreDeletedAndWritten(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const [pushDeleted, pushKept] = [await EarlierPushesTests.pusherAsync(host, "alpha"), await EarlierPushesTests.pusherAsync(host, "beta")];
    const deleted = await pushDeleted("b1");
    await pushKept("b2");
    await pushKept("b3");
    await pushDeleted("b4");
    const before = await PushRecording.messageIdsAsync(host);
    const remotes = new FakePushRemotes();
    const { signal } = new AbortController();
    await using background = new SecondConnectionReader(host.directory.path, async () => {
      if (background.counts.length > 1)
        return;
      await host.chats.deleteAsync(new ChatIdParams(deleted.id));
      await pushKept("b5");
    });

    await new EarlierPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, background, new RecordedRests()).runAsync(signal);

    const later = (await PushRecording.messageIdsAsync(host)).filter(t => t > Listed.at(before, 4));
    Assert.areEqual("5,3,0", background.counts.join());
    Assert.areEqual([...before.slice(0, 5), ...later].join(), background.batches.flat().map(t => t.readString("id")).join());
    Assert.areEqual("noldova-com/app:b2,noldova-com/app:b3,noldova-com/app:b5", await PushRecording.pushesAsync(host));
    Assert.areEqual("none", await EarlierPushesTests.placeAsync(host));
    Assert.isTrue(background.statements.every(t => t === Resources.selectEarlierReplies) && background.signals.every(t => t === signal));
  }

  @TestMethod
  public async stopsReadingEarlierRepliesAfterTheOneItReadsWhenTheAppCloses(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    for (const name of ["b1", "b2"])
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    const remotes = new FakePushRemotes();
    const stop = new AbortController();
    remotes.onRead = () => stop.abort();

    await new EarlierPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, undefined, new RecordedRests())
      .runAsync(stop.signal);
    const owed = await host.context.database.connection.queryAsync(new SqlQuery("SELECT position FROM earlierPushes"));

    Assert.areEqual("noldova-com/app:b1", await PushRecording.pushesAsync(host));
    Assert.areEqual(1, owed.length);
  }

  @TestMethod
  public async recordsAPushWhoseLogChangedAfterAnEarlierStepReadIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    clone.push("late", "2026-01-01T08:00:00Z", "aaaaaa");
    for (const name of ["b1", "b2", "b3"])
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    let at = "";
    await PushRecording.askAsync(host, chat, "Push late", null, PushRecording.ended("git push origin late", "a"), () => {
      at = new Date().toISOString();
    });
    const remotes = new FakePushRemotes();
    const rests = new FirstRest(() => clone.push("late", at, "bbbbbb"));

    await new EarlierPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, undefined, rests, 0).runAsync(new AbortController().signal);

    Assert.areEqual("noldova-com/app:b1,noldova-com/app:b2,noldova-com/app:b3,noldova-com/app:late", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async looksAtTheClonesOnceForTheStepsOfAMinute(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const folder = join(project.rootPath, "app");
    const clone = new PushedClone(folder);
    for (const name of ["b1", "b2", "b3", "b4"])
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    await PushRecording.askAsync(host, chat, "Look", null, PushRecording.ended("ls", "a"));
    const remotes = new FakePushRemotes();
    const rests = new FirstRest(() => renameSync(folder, join(project.rootPath, "..", "moved")));

    await new EarlierPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, undefined, rests).runAsync(new AbortController().signal);

    Assert.areEqual("noldova-com/app:b1,noldova-com/app:b2,noldova-com/app:b3,noldova-com/app:b4", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async findsTheClonesOfALaterStepThatCameBackAfterAnEarlierStepLookedForThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const folder = join(project.rootPath, "app");
    const clone = new PushedClone(folder);
    for (const name of ["b1", "b2", "b3", "b4", "b5", "b6"])
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
    const away = join(project.rootPath, "..", "away");
    renameSync(folder, away);
    utimesSync(project.rootPath, 1_765_785_600, 1_765_785_600);
    const remotes = new FakePushRemotes();
    const rests = new FirstRest(() => {
      renameSync(away, folder);
      utimesSync(project.rootPath, 1_765_785_660, 1_765_785_660);
    });

    await new EarlierPushes(host.context, PushRecording.recorderOf(host, remotes), remotes, host.log, undefined, rests).runAsync(new AbortController().signal);

    const pushes = await PushRecording.pushesAsync(host);
    Assert.areEqual("false,true", [pushes.includes("app:b1"), pushes.includes("app:b6")].join(), pushes);
  }

  @TestMethod
  public async readsTheLogsAnewForAReplyThatEndedAfterTheRunLookedAtThem(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const remotes = new FakePushRemotes();
    const recorder = PushRecording.recorderOf(host, remotes);
    clone.push("one", "2026-01-01T08:00:00Z");
    const reader = new PushLogReader();
    await reader.readAsync(await reader.placesUnderAsync(project.rootPath), 0);

    const reply = await PushRecording.askAsync(host, chat, "Push two", null, PushRecording.ended("git push origin two", "a"),
      () => clone.push("two", new Date().toISOString()));
    await recorder.settleAsync(reply.id, reader);

    Assert.areEqual("noldova-com/app:two", await PushRecording.pushesAsync(host));
  }

  @TestMethod
  public async passesOverAnEarlierReplyThatFailsAndSaysWhyItStopped(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const project = await host.openProjectAsync();
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    const reply = await PushRecording.askAsync(host, chat, "Push", null, PushRecording.ended("git push origin one", "a"),
      () => clone.push("one", new Date().toISOString()));
    const remotes = new FakePushRemotes();
    remotes.failure = new Error("no git");
    const recorder = PushRecording.recorderOf(host, remotes);
    const earlier = new EarlierPushes(host.context, recorder, remotes, host.log, undefined, new RecordedRests());

    await earlier.runAsync(new AbortController().signal);
    const owed = await PushRecording.owedAsync(host);
    await host.context.database.connection.executeAsync(new SqlQuery("DROP TABLE earlierPushes"));
    await earlier.runAsync(new AbortController().signal);

    Assert.isTrue(host.log.lines.some(t => t.includes("weren't recorded: Error")), host.log.lines.join("\n"));
    Assert.areEqual(reply.id, owed);
    Assert.isTrue(host.log.lines.some(t => t.startsWith("Reading the pushes of earlier replies stopped")), host.log.lines.join("\n"));
  }

  private static async pusherAsync(host: CoreHost, projectName: string): Promise<(name: string) => Promise<Chat>> {
    const project = await host.openProjectAsync(projectName);
    const chat = await host.createChatAsync(project);
    const clone = new PushedClone(join(project.rootPath, "app"));
    return async name => {
      await PushRecording.askAsync(host, chat, `Push ${name}`, null, PushRecording.ended(`git push origin ${name}`, "a"),
        () => clone.push(name, new Date().toISOString()));
      return chat;
    };
  }

  private static async placeAsync(host: CoreHost): Promise<string> {
    const [row] = await host.context.database.connection.queryAsync(new SqlQuery("SELECT position FROM earlierPushes"));
    return row?.readString("position") ?? "none";
  }
}
