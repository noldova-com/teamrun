/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SettingType } from "@noldova/desktop.protocol";
import { ProductInfo } from "@noldova/desktop.runtime";

import { BoundedWait } from "../fixtures/bounded-wait.fixture.js";
import { ProductFile } from "../fixtures/product-file.fixture.js";
import { ResumedContents } from "../fixtures/resumed-contents.fixture.js";
import { SampleCheckpoints } from "../fixtures/sample-checkpoints.fixture.js";
import { SavedSettings } from "../fixtures/saved-settings.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { SampleClock } from "../fixtures/updates/sample-clock.fixture.js";
import { SampleContents } from "../fixtures/updates/sample-contents.fixture.js";
import { SampleMethods } from "../fixtures/updates/sample-methods.fixture.js";
import { SampleRun } from "../fixtures/updates/sample-run.fixture.js";
import { UpdateData } from "../fixtures/updates/update-data.fixture.js";
import { UpdateDataMaker } from "../fixtures/updates/update-data-maker.fixture.js";

@TestClass
export class UpdatesTests {
  private static readonly USED_TIME: number = 19_800;
  private static readonly STEPS: readonly number[] = [50, 50, 50];
  private static readonly LOSSES: ReadonlyMap<string, string> = new Map([
    ["a chat's project", "UPDATE chats SET projectId = NULL, json = json_set(json, '$.projectId', NULL) WHERE json_extract(json, '$.title') = 'Release notes'"],
    ["a reply's link", "UPDATE messages SET json = json_set(json, '$.inReplyTo', NULL) WHERE status = 'Cancelled'"],
    ["a message's mentions", "UPDATE messages SET json = json_remove(json, '$.mentions') WHERE json_type(json, '$.mentions') = 'array'"],
    ["a reply's teammate", "UPDATE messages SET json = json_remove(json, '$.teammateId', '$.teammateName') WHERE json_type(json, '$.teammateId') = 'text'"],
    ["a teammate's reply's provider", "UPDATE messages SET json = json_set(json, '$.provenance.providerId', NULL) WHERE json_type(json, '$.provenance') = 'object' "
      + "AND json_type(json, '$.teammateId') = 'text'"],
    ["a reply's model", "UPDATE messages SET json = json_set(json, '$.provenance.requested.model', 'other') WHERE json_type(json, '$.provenance') = 'object'"],
    ["a waiting message's text", "UPDATE waitingMessages SET json = json_set(json, '$.message.text', 'other')"],
    ["a reading position's message", "UPDATE readingPositions SET json = json_set(json, '$.messageId', (SELECT id FROM messages WHERE status = 'Failed'))"]
  ]);

  @TestMethod
  public async keepsEverythingAnEarlierVersionSavedAndChangesNothingMoreAtTheNextStart(): Promise<void> {
    using _ = new ProductFile();
    const started = Date.now();
    const launcher = join("command", ProductInfo.current.slug);
    const versions = UpdateData.versions();
    for (const version of versions) {
      using directory = new TemporaryDirectory();
      const data = UpdateData.copy(version, directory.path);

      const updated = await UpdatesTests.readAsync(version, data, started);
      const rows = data.readRows();
      const files = data.readFiles();
      const again = await UpdatesTests.readAsync(version, data, started);

      for (const [name, held] of Object.entries(ResumedContents.of(data.contents)))
        Assert.areEqual(JSON.stringify(held, null, 1), JSON.stringify(updated[name], null, 1), `${name} of ${version}`);
      Assert.areEqual(JSON.stringify(updated), JSON.stringify(again), `second start of ${version}`);
      Assert.areEqual(rows.join("\n"), data.readRows().join("\n"), `rows of ${version}`);
      Assert.areEqual(files.join("\n"), data.readFiles().join("\n"), `files of ${version}`);
      Assert.isTrue(files.some(t => t.startsWith(`${launcher} `)), `launcher of ${version}`);
    }
    Assert.isTrue(versions.length > 0);
  }

  @TestMethod
  public async seesEachLinkAnUpdateCouldLose(): Promise<void> {
    const started = Date.now();
    const version = UpdatesTests.newestOf(UpdateData.versions());
    for (const [link, loss] of UpdatesTests.LOSSES) {
      using directory = new TemporaryDirectory();
      const data = UpdateData.copy(version, directory.path);
      Assert.isTrue(data.run(loss) > 0, link);

      const updated = await UpdatesTests.readAsync(`${version} without ${link}`, data, started);

      const held = ResumedContents.of(data.contents);
      Assert.isTrue(Object.keys(held).some(t => JSON.stringify(held[t]) !== JSON.stringify(updated[t])), link);
    }
  }

  @TestMethod
  public keepsEverySettingAnEarlierVersionSaved(): void {
    const types = SavedSettings.types();
    for (const version of UpdateData.versions())
      Assert.areEqual(String.empty, SavedSettings.refusedOf(UpdatesTests.settingsOf(UpdateData.readContents(version)), types).join(), `settings of ${version}`);

    const changed = new Map([...types, ["teamrun.preventSleep", SettingType.text(200)], ["teamrun.emptyReplies", SettingType.text(200)],
      ["teamrun.chainHopLimit", SettingType.number(0, 5, 1)], ["teamrun.titleModel", SettingType.boolean()]]);
    changed.delete("teamrun.outsidePort");
    Assert.areEqual("teamrun.chainHopLimit,teamrun.emptyReplies,teamrun.outsidePort,teamrun.preventSleep,teamrun.titleModel",
      [...SavedSettings.refusedOf(UpdateDataMaker.settings, changed)].sort().join());
    Assert.areEqual(String.empty, [...types.keys()].filter(t => !Object.hasOwn(UpdateDataMaker.settings, t)).join());
  }

  @TestMethod
  public async endsTheWaitForAnEmptyChatAndNamesTheReleaseAndChatOfAnUnfinishedMessageAtTheTestsDeadlineThoughOtherWorkKeepsEnding(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using run = await SampleRun.startAsync(directory.path.replaceAll("\\", "/"), undefined, undefined, SampleCheckpoints.services());
    const chatId = (await run.methods.readAsync("chatCreate", { projectId: null, title: "Empty" })).readString("id");
    await run.methods.settleAsync(chatId);

    run.context.methods.set("teamrun.messageList", { handleAsync: () => Promise.resolve([{ status: "Running", endedAt: null }]) });
    const clock = new SteppedClock(UpdatesTests.USED_TIME);

    const settling = Assert.throwsAsync(() => UpdatesTests.settleAsync("0.0.1", new SampleMethods(run.context, 0, clock)), Error);
    for (const step of UpdatesTests.STEPS) {
      await clock.nextWaitAsync();
      clock.time += step;
      run.context.beginWork("other work")[Symbol.dispose]();
    }
    await clock.nextWaitAsync();
    clock.expire();
    const failure = await settling;

    Assert.areEqual(`Empty of 0.0.1: Error: Chat ${chatId} didn't settle within 20000 ms of the test: its last message is Running, and the open work is none.`,
      failure.message);
    Assert.areEqual("200,150,100,50", clock.waits.join());
    Assert.areEqual(20_000, clock.time);
  }

  @TestMethod
  public waitsForTheSamplesWithinTheRunnersTimeLimit(): void {
    const budget = process.env["NOLDOVA_TEST_BUDGET"];

    Assert.isTrue(SampleMethods.BUDGET < Number(budget), String(budget));
  }

  private static async readAsync(version: string, data: UpdateData, testStarted: number): Promise<JsonObject> {
    const saved = UpdatesTests.settingsOf(data.contents);
    const settings = SavedSettings.loadOf(saved);
    await using run = await SampleRun.startAsync(data.root, settings, testStarted, SampleCheckpoints.services());
    await UpdatesTests.settleAsync(version, run.methods);
    const over = new AbortController();
    try {
      await BoundedWait.endAsync(data.whenIssuesReadAsync(over.signal));
    }
    finally {
      over.abort();
    }
    Assert.areEqual(String.empty, SavedSettings.changedOf(saved, settings).join(), `settings of ${version} after the start`);
    return await new SampleContents(run.methods).readAsync();
  }

  private static async settleAsync(version: string, methods: SampleMethods): Promise<void> {
    for (const project of [null, ...(await methods.listAsync("projectList")).map(t => t.readObject("project").readString("id"))])
      for (const chat of await methods.listAsync("chatList", { projectId: project }))
        await methods.settleAsync(chat.readString("id")).catch((error: unknown) => {
          throw new Error(`${chat.readString("title")} of ${version}: ${String(error)}`);
        });
  }

  private static settingsOf(contents: JsonObject): JsonObject {
    return JsonReader.fromValue(contents).readObject("settings").toJson();
  }

  private static newestOf(versions: readonly string[]): string {
    const newest = versions.toSorted((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1);
    Assert.isDefined(newest);
    return newest;
  }
}

class SteppedClock extends SampleClock {
  public time: number;
  public readonly waits: number[] = [];
  private last: number = 0;
  private waiting: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private expiring: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor(time: number) {
    super();
    this.time = time;
  }

  public override now(): number {
    return this.time;
  }

  public override waitAsync(milliseconds: number): Promise<void> {
    this.waits.push(milliseconds);
    this.last = milliseconds;
    this.expiring = Promise.withResolvers<void>();
    this.waiting.resolve();
    return this.expiring.promise;
  }

  public async nextWaitAsync(): Promise<void> {
    await this.waiting.promise;
    this.waiting = Promise.withResolvers<void>();
  }

  public expire(): void {
    this.time += this.last;
    this.expiring.resolve();
  }
}
