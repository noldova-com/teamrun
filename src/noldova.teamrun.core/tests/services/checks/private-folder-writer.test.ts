/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";

import { type JsonObject, JsonReader } from "@noldova/context.json";
import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import { PrivateFolderReader, PrivateFolderWriter } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { ServiceException } from "@noldova/teamrun.services";

import { LinkRights } from "../../fixtures/link-rights.fixture.js";
import { PrivateFolderHost } from "../../fixtures/private-folder-host.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const makesLinks = LinkRights.canMakeFileLinks() ? (): void => undefined : Skip(LinkRights.missing);

@TestClass
export class PrivateFolderWriterTests {
  @TestMethod
  public async addsAndTakesOffFoldersAndKeepsWhatItDoesntKnow(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);
    const [shop, garden] = PrivateFolderWriterTests.folders(data);
    const old = { folder: garden, at: "2026-12-01T10:00:00.000Z" };
    writeFileSync(reader.file, JSON.stringify({ version: 1, note: "kept", folders: [], freed: [old, { folder: shop, at: "2026-12-02T10:00:00.000Z" }, 7] }));

    await writer.addAsync(() => Promise.resolve([shop, shop]));
    const added = PrivateFolderWriterTests.read(reader);
    await writer.removeAsync(() => Promise.resolve([shop]));
    const removed = PrivateFolderWriterTests.read(reader);
    const { freed } = await reader.readAsync();

    Assert.areEqual(JSON.stringify({ version: 1, note: "kept", folders: [shop], freed: [old] }), JSON.stringify(added));
    Assert.areEqual("kept 0", `${String(removed["note"])} ${Array.isArray(removed["folders"]) ? removed["folders"].length : "none"}`);
    Assert.areEqual(`${garden},${shop}`, freed.map(t => t.folder).join());
    Assert.areEqual(1, readdirSync(data.home).filter(t => t.startsWith("private-folders")).length);
    if (process.platform !== "win32")
      Assert.areEqual(0o600, statSync(reader.file).mode & 0o777);
  }

  @TestMethod
  @makesLinks
  public async addsAFolderWithItsRealPathAndTakesBothOff(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);
    const [shop] = PrivateFolderWriterTests.folders(data);
    const link = join(realpathSync(data.home), "link");
    symlinkSync(shop, link, "dir");

    await writer.addAsync(() => PrivateFolderReader.withPlacesAsync([link]));
    const added = (await reader.readAsync()).folders;
    await writer.removeAsync(() => Promise.resolve([link, shop]));
    const after = await reader.readAsync();

    Assert.areEqual(`${link},${shop}`, added.join());
    Assert.areEqual(0, after.folders.length);
    Assert.areEqual(`${link},${shop}`, after.freed.map(t => t.folder).join());
  }

  @TestMethod
  public async writesNothingWhenNoFolderIsTakenOff(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);

    await writer.removeAsync(() => Promise.resolve([]));

    Assert.isFalse(existsSync(reader.file));
  }

  @TestMethod
  public async writesNothingWhenNoFreedFolderIsForgotten(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);
    const [shop] = PrivateFolderWriterTests.folders(data);

    await writer.forgetFreedAsync([shop]);

    Assert.isFalse(existsSync(reader.file));
  }

  @TestMethod
  public async makesTheListAgainOnlyWhenItIsGone(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);
    const [shop, garden] = PrivateFolderWriterTests.folders(data);

    await writer.restoreAsync([shop]);
    await writer.restoreAsync([garden]);

    Assert.areEqual(shop, (await reader.readAsync()).folders.join());
  }

  @TestMethod
  public async changesNoListItCantRead(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);
    writeFileSync(reader.file, "half a fi");

    const refused = await Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([data.home])), ServiceException);

    Assert.areEqual("TeamRun can't read the list of private folders, so it doesn't change it.", refused.message);
    Assert.areEqual("half a fi", readFileSync(reader.file, "utf8"));
    Assert.areEqual(1, readdirSync(data.home).filter(t => t.startsWith("private-folders")).length);
  }

  @TestMethod
  public async putsNoWholeDriveOnTheList(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer } = new PrivateFolderHost(data);

    const refused = await Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([parse(data.home).root])), ServiceException);

    Assert.areEqual("A whole drive can't be on the list. Please choose a folder in it.", refused.message);
    Assert.areEqual("Missing", (await reader.readAsync()).state);
  }

  @TestMethod
  public async waitsTwoSecondsForAnotherAppAndThenGivesUp(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer, timer } = new PrivateFolderHost(data);
    const lock = `${reader.file}.lock`;
    writeFileSync(lock, "another app");
    const change = writer.addAsync(() => Promise.resolve([data.home]));
    const refusal = Assert.throwsAsync(() => change, ServiceException);
    await PrivateFolderWriterTests.passTwoSecondsAsync(timer);

    const refused = await refusal;

    Assert.areEqual("Another app is changing the list of private folders. Please try again.", refused.message);
    Assert.areEqual("another app", readFileSync(lock, "utf8"));
    Assert.areEqual("Missing", (await reader.readAsync()).state);
  }

  @TestMethod
  public async takesALeftLockAwayAfterTenSeconds(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const { reader, writer, timer } = new PrivateFolderHost(data);
    const [shop] = PrivateFolderWriterTests.folders(data);
    const lock = `${reader.file}.lock`;
    writeFileSync(lock, "left over");
    const before = new Date(Date.now() - 11_000);
    utimesSync(lock, before, before);
    const waited = timer.delayed.then(() => timer.advance(50));

    await writer.addAsync(() => Promise.resolve([shop]));
    await waited;

    Assert.areEqual(shop, (await reader.readAsync()).folders.join());
    Assert.areEqual(1, readdirSync(data.home).filter(t => t.startsWith("private-folders")).length);
  }

  @TestMethod
  public async savesNothingOnceAnotherAppTookTheLock(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const reader = new PrivateFolderReader(data.path);
    const lock = `${reader.file}.lock`;
    const readAsync = reader.readAsync.bind(reader);
    reader.readAsync = () => {
      writeFileSync(lock, "another app");
      return readAsync();
    };

    const writer = new PrivateFolderWriter(reader, new ManualTimer());
    const refused = await Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([data.home])), ServiceException);

    Assert.areEqual("Another app is changing the list of private folders. Please try again.", refused.message);
    Assert.areEqual("another app", readFileSync(lock, "utf8"));
    Assert.areEqual("private-folders.json.lock", readdirSync(data.home).filter(t => t.startsWith("private-folders")).join());
  }

  @TestMethod
  public async savesNothingOnceItsLockIsGone(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const reader = new PrivateFolderReader(data.path);
    const readAsync = reader.readAsync.bind(reader);
    reader.readAsync = () => {
      rmSync(`${reader.file}.lock`);
      return readAsync();
    };

    const writer = new PrivateFolderWriter(reader, new ManualTimer());
    const refused = await Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([data.home])), ServiceException);

    Assert.areEqual("Another app is changing the list of private folders. Please try again.", refused.message);
    Assert.areEqual(0, readdirSync(data.home).filter(t => t.startsWith("private-folders")).length);
  }

  @TestMethod
  public async givesUpWhereItCanMakeNoLock(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const timer = new ManualTimer();
    const writer = new PrivateFolderWriter(new PrivateFolderReader(join(data.home, "gone", "teamrun", "modules", "teamrun")), timer);
    const refusal = Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([data.home])), ServiceException);
    await PrivateFolderWriterTests.passTwoSecondsAsync(timer);

    Assert.areEqual("Another app is changing the list of private folders. Please try again.", (await refusal).message);
  }

  @TestMethod
  public async saysWhenTheListCantBeSaved(): Promise<void> {
    using data = new TemporaryDataDirectory("teamrun", "modules", "teamrun");
    const reader = new PrivateFolderReader(data.path);
    const readAsync = reader.readAsync.bind(reader);
    reader.readAsync = async () => {
      const list = await readAsync();
      mkdirSync(join(reader.file, "taken"), { recursive: true });
      return list;
    };

    const writer = new PrivateFolderWriter(reader, new ManualTimer());
    const refused = await Assert.throwsAsync(() => writer.addAsync(() => Promise.resolve([data.home])), ServiceException);

    Assert.areEqual("The list of private folders couldn't be saved. Please try again.", refused.message);
    Assert.areEqual("private-folders.json", readdirSync(data.home).filter(t => t.startsWith("private-folders")).join());
  }

  private static async passTwoSecondsAsync(timer: ManualTimer): Promise<void> {
    for (let step = 0; step < 40; step++) {
      await timer.delayed;
      timer.advance(50);
    }
  }

  private static folders(data: TemporaryDataDirectory): readonly [string, string] {
    const home = realpathSync(data.home);
    const [shop, garden] = [join(home, "shop"), join(home, "garden")];
    mkdirSync(shop);
    mkdirSync(garden);
    return [shop, garden];
  }

  private static read(reader: PrivateFolderReader): JsonObject {
    return JsonReader.parse(readFileSync(reader.file, "utf8")).toJson();
  }
}
