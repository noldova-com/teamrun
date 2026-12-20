/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SettingType } from "@noldova/desktop.protocol";

import { ResumedContents } from "../fixtures/resumed-contents.fixture.js";
import { SavedSettings } from "../fixtures/saved-settings.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { SampleContents } from "../fixtures/updates/sample-contents.fixture.js";
import { SampleMethods } from "../fixtures/updates/sample-methods.fixture.js";
import { SampleRun } from "../fixtures/updates/sample-run.fixture.js";
import { UpdateData } from "../fixtures/updates/update-data.fixture.js";
import { UpdateDataMaker } from "../fixtures/updates/update-data-maker.fixture.js";

@TestClass
export class UpdatesTests {
  private static readonly LOSSES: ReadonlyMap<string, string> = new Map([
    ["a chat's project", "UPDATE chats SET projectId = NULL, json = json_set(json, '$.projectId', NULL) WHERE json_extract(json, '$.title') = 'Release notes'"],
    ["a reply's link", "UPDATE messages SET json = json_set(json, '$.inReplyTo', NULL) WHERE status = 'Cancelled'"],
    ["a message's mentions", "UPDATE messages SET json = json_remove(json, '$.mentions') WHERE json_type(json, '$.mentions') = 'array'"],
    ["a reply's teammate", "UPDATE messages SET json = json_remove(json, '$.teammateId', '$.teammateName') WHERE json_type(json, '$.teammateId') = 'text'"],
    ["a reply's provider", "UPDATE messages SET json = json_set(json, '$.provenance.providerId', NULL) WHERE json_type(json, '$.provenance') = 'object'"],
    ["a reply's model", "UPDATE messages SET json = json_set(json, '$.provenance.requested.model', 'other') WHERE json_type(json, '$.provenance') = 'object'"],
    ["a waiting message's model", "UPDATE waitingMessages SET json = json_set(json, '$.message.requested.model', 'other')"],
    ["a reading position's message", "UPDATE readingPositions SET json = json_set(json, '$.messageId', (SELECT id FROM messages WHERE status = 'Failed'))"]
  ]);

  @TestMethod
  public async keepsEverythingAnEarlierVersionSavedAndChangesNothingMoreAtTheNextStart(): Promise<void> {
    const versions = UpdateData.versions();
    for (const version of versions) {
      using directory = new TemporaryDirectory();
      const data = UpdateData.copy(version, directory.path);

      const updated = await UpdatesTests.readAsync(version, data);
      const rows = data.readRows();
      const files = data.readFiles();
      const again = await UpdatesTests.readAsync(version, data);

      for (const [name, held] of Object.entries(ResumedContents.of(data.contents)))
        Assert.areEqual(JSON.stringify(held, null, 1), JSON.stringify(updated[name], null, 1), `${name} of ${version}`);
      Assert.areEqual(JSON.stringify(updated), JSON.stringify(again), `second start of ${version}`);
      Assert.areEqual(rows.join("\n"), data.readRows().join("\n"), `rows of ${version}`);
      Assert.areEqual(files.join("\n"), data.readFiles().join("\n"), `files of ${version}`);
    }
    Assert.isTrue(versions.length > 0);
  }

  @TestMethod
  public async seesEachLinkAnUpdateCouldLose(): Promise<void> {
    const version = UpdatesTests.newestOf(UpdateData.versions());
    for (const [link, loss] of UpdatesTests.LOSSES) {
      using directory = new TemporaryDirectory();
      const data = UpdateData.copy(version, directory.path);
      Assert.isTrue(data.run(loss) > 0, link);

      const updated = await UpdatesTests.readAsync(version, data);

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
  public async endsTheWaitForAnEmptyChatAndNamesAnUnfinishedMessageNothingWorksOn(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using run = await SampleRun.startAsync(directory.path.replaceAll("\\", "/"));
    const chatId = (await run.methods.readAsync("chatCreate", { projectId: null, title: "Empty" })).readString("id");
    await run.methods.settleAsync(chatId);

    run.context.methods.set("teamrun.messageList", { handleAsync: () => Promise.resolve([{ status: "Running", endedAt: null }]) });
    const failure = await Assert.throwsAsync(() => new SampleMethods(run.context, 1).settleAsync(chatId), Error);

    Assert.areEqual(`Chat ${chatId} didn't settle within 1 ms: its last message is Running, and the open work is none.`, failure.message);
  }

  private static async readAsync(version: string, data: UpdateData): Promise<JsonObject> {
    const saved = UpdatesTests.settingsOf(data.contents);
    const settings = SavedSettings.loadOf(saved);
    await using run = await SampleRun.startAsync(data.root, settings);
    for (const project of [null, ...(await run.methods.listAsync("projectList")).map(t => t.readObject("project").readString("id"))])
      for (const chat of await run.methods.listAsync("chatList", { projectId: project }))
        await run.methods.settleAsync(chat.readString("id")).catch((error: unknown) => {
          throw new Error(`${chat.readString("title")} of ${version}: ${String(error)}`);
        });
    Assert.areEqual(String.empty, SavedSettings.changedOf(saved, settings).join(), `settings of ${version} after the start`);
    return await new SampleContents(run.methods).readAsync();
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
