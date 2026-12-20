/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { DeclaredSettings } from "../fixtures/declared-settings.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";
import { SampleContents } from "../fixtures/updates/sample-contents.fixture.js";
import { SampleRun } from "../fixtures/updates/sample-run.fixture.js";
import { UpdateData } from "../fixtures/updates/update-data.fixture.js";

@TestClass
export class UpdatesTests {
  private static readonly WAITING_CHAT: string = "Release notes";
  private static readonly RESUMED: string = [
    "User Completed: Write the notes",
    "Provider Cancelled: I am reading the changes.",
    "User Completed: Keep them short",
    "Provider Completed: Done.",
    "0 waiting"
  ].join("\n");
  private static readonly RETIRED: readonly string[] = ["teamrun.showWakeReason"];

  @TestMethod
  public async keepsEverythingAnEarlierVersionSavedAndChangesNothingMoreAtTheNextStart(): Promise<void> {
    const versions = UpdateData.versions();
    for (const version of versions) {
      using directory = new TemporaryDirectory();
      const data = UpdateData.copy(version, directory.path);

      const updated = await UpdatesTests.readAsync(data);
      const rows = data.readRows();
      const files = data.readFiles();
      const again = await UpdatesTests.readAsync(data);

      for (const [name, held] of Object.entries(data.contents).filter(([t]) => !["root", "settings", "chats"].includes(t)))
        Assert.areEqual(JSON.stringify(held), JSON.stringify(updated[name]), `${name} of ${version}`);
      Assert.areEqual(UpdatesTests.otherChatsOf(data.contents), UpdatesTests.otherChatsOf(updated), `chats of ${version}`);
      Assert.areEqual(UpdatesTests.RESUMED, UpdatesTests.messagesOf(updated), `waiting chat of ${version}`);
      Assert.areEqual(JSON.stringify(updated), JSON.stringify(again), `second start of ${version}`);
      Assert.areEqual(rows.join("\n"), data.readRows().join("\n"), `rows of ${version}`);
      Assert.areEqual(files.join("\n"), data.readFiles().join("\n"), `files of ${version}`);
    }
    Assert.isTrue(versions.length > 0);
  }

  @TestMethod
  public keepsEverySettingAnEarlierVersionSaved(): void {
    const file = join(dirname(fileURLToPath(import.meta.resolve("@noldova/teamrun/package.json"))), "settings.json");
    const choices = new Map(JsonReader.parse(readFileSync(file, "utf8"), file).readObjectArray("settings")
      .map(t => [t.readString("name"), t.readObject("type")]));
    for (const version of UpdateData.versions()) {
      const settings = new DeclaredSettings();
      const saved = JsonReader.fromValue(UpdateData.readContents(version)).readObject("settings").toJson();
      for (const [name, value] of Object.entries(saved).filter(([t]) => !UpdatesTests.RETIRED.includes(t))) {
        settings.writeFromWindow(name, value);
        const type = choices.get(name);
        const offered = type?.hasField("options") === true ? type.readObjectArray("options").map(t => t.readString("value")) : [value];
        Assert.isTrue(offered.includes(value), `${name} of ${version}`);
      }
    }
  }

  private static async readAsync(data: UpdateData): Promise<JsonObject> {
    await using run = await SampleRun.startAsync(data.root);
    for (const project of [null, ...(await run.methods.listAsync("projectList")).map(t => t.readObject("project").readString("id"))])
      for (const chat of await run.methods.listAsync("chatList", { projectId: project }))
        await run.methods.settleAsync(chat.readString("id"));
    return await new SampleContents(run.methods).readAsync();
  }

  private static messagesOf(contents: JsonObject): string {
    return JsonReader.fromValue(contents).readObjectArray("chats").filter(t => t.readString("title") === UpdatesTests.WAITING_CHAT).flatMap(chat => [
      ...chat.readObjectArray("messages").map(t =>
        `${t.readString("author")} ${t.readString("status")}: ${t.readObjectArray("details").map(u => u.readString("text")).join(" ")}`),
      `${chat.readObjectArray("waiting").length} waiting`
    ]).join("\n");
  }

  private static otherChatsOf(contents: JsonObject): string {
    return JsonReader.fromValue(contents).readObjectArray("chats").filter(t => t.readString("title") !== UpdatesTests.WAITING_CHAT)
      .map(t => JSON.stringify(t.toJson(), null, 1)).join("\n");
  }
}
