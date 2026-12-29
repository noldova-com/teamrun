/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, parse } from "node:path";

import { Assert, Skip, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PrivateFolderList, PrivateFolderReader, PrivateListState } from "@noldova/teamrun.core";

import { LinkRights } from "../../fixtures/link-rights.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

const makesLinks = LinkRights.canMakeFileLinks() ? (): void => undefined : Skip(LinkRights.missing);
const onWindows = process.platform === "win32" ? (): void => undefined : Skip("Only Windows has drive letters.");

@TestClass
export class PrivateFolderReaderTests {
  @TestMethod
  public async readsTheListBesideTheDataRootAndSaysWhenThereIsNone(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const before = await reader.readAsync();
    const shop = join(home.path, "shop");
    writeFileSync(join(home.path, "private-folders.json"), JSON.stringify({ version: 1, folders: [shop], note: "kept" }));

    const after = await reader.readAsync();

    Assert.areEqual(join(home.path, "private-folders.json"), reader.file);
    Assert.areEqual("Missing 0", `${before.state} ${before.folders.length}`);
    Assert.areEqual(`Read ${shop}`, `${after.state} ${after.folders.join()}`);
    Assert.isFalse(await reader.isPrivateAsync(shop, before));
    Assert.isTrue(await reader.isPrivateAsync(shop, after));
  }

  @TestMethod
  @TestData("nothing", "")
  @TestData("half a file", "{ \"version\": 1, \"folders\": [\"/exa")
  @TestData("a list without the object", "[\"/example/work/shop\"]")
  @TestData("no version", "{ \"folders\": [] }")
  @TestData("a higher version", "{ \"version\": 2, \"folders\": [] }")
  @TestData("no folders", "{ \"version\": 1 }")
  @TestData("a number in the list", "{ \"version\": 1, \"folders\": [7] }")
  @TestData("a relative path", "{ \"version\": 1, \"folders\": [\"work/shop\"] }")
  @TestData("a slash at the end", "{ \"version\": 1, \"folders\": [\"/example/work/shop/\"] }")
  public async countsEveryFolderAsPrivateWhenTheListIsInAnotherForm(name: string, text: string): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    writeFileSync(reader.file, text);

    const list = await reader.readAsync();

    Assert.areEqual(`${name}: Unreadable 0`, `${name}: ${list.state} ${list.folders.length}`);
    Assert.isTrue(await reader.isPrivateAsync(join(home.path, "garden"), list));
  }

  @TestMethod
  public async countsEveryFolderAsPrivateWhenTheListCantBeOpened(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    mkdirSync(reader.file);
    const unnamed = new PrivateFolderReader(join(home.path, "with\0nothing", "teamrun", "modules", "teamrun"));

    Assert.areEqual("Unreadable Unreadable", `${(await reader.readAsync()).state} ${(await unnamed.readAsync()).state}`);
  }

  @TestMethod
  @makesLinks
  public async countsALinkToAListThatIsGoneAsUnreadable(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    symlinkSync(join(home.path, "gone.json"), reader.file, "file");

    Assert.areEqual(PrivateListState.Unreadable, (await reader.readAsync()).state);
  }

  @TestMethod
  @TestData("work/shop", true)
  @TestData("work/shop/src/cart", true)
  @TestData("work", true)
  @TestData("work/shopping", false)
  @TestData("work/garden", false)
  @TestData("work/shop/..cart", true)
  public async holdsTheFolderWhatIsInItAndWhatHoldsIt(folder: string, expected: boolean): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const list = new PrivateFolderList(PrivateListState.Read, [join(home.path, "work", "shop")]);

    Assert.areEqual(expected, await reader.isPrivateAsync(join(home.path, ...folder.split("/")), list));
    mkdirSync(join(home.path, ...folder.split("/")), { recursive: true });
    Assert.areEqual(expected, await reader.isPrivateAsync(join(home.path, ...folder.split("/")), list));
  }

  @TestMethod
  public async followsALinkFromEitherSide(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const shop = join(home.path, "shop");
    const link = join(home.path, "link");
    mkdirSync(join(shop, "src"), { recursive: true });
    symlinkSync(shop, link, "junction");

    Assert.isTrue(await reader.isPrivateAsync(join(link, "src"), new PrivateFolderList(PrivateListState.Read, [shop])));
    Assert.isTrue(await reader.isPrivateAsync(join(shop, "new", "deep"), new PrivateFolderList(PrivateListState.Read, [link])));
    Assert.isTrue(await reader.isPrivateAsync(link, new PrivateFolderList(PrivateListState.Read, [link])));
    Assert.isFalse(await reader.isPrivateAsync(join(home.path, "garden"), new PrivateFolderList(PrivateListState.Read, [link])));
  }

  @TestMethod
  @TestData("win32", true)
  @TestData("darwin", true)
  @TestData("linux", process.platform === "win32")
  public async readsUpperAndLowerCaseAsTheSystemDoes(platform: string, expected: boolean): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"), platform);
    const list = new PrivateFolderList(PrivateListState.Read, [join(home.path, "work", "\u00dcber")]);

    Assert.areEqual(expected, await reader.isPrivateAsync(join(home.path, "work", "\u00fcBER"), list));
  }

  @TestMethod
  public async readsBothUnicodeFormsOfANameAsOne(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"), "linux");
    const list = new PrivateFolderList(PrivateListState.Read, [join(home.path, "Cafe\u0301")]);

    Assert.isTrue(await reader.isPrivateAsync(join(home.path, "Caf\u00e9", "menu"), list));
  }

  @TestMethod
  public async countsTheWholeDiskAsPrivateWhileItHoldsAPrivateFolder(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));

    Assert.isTrue(await reader.isPrivateAsync(parse(home.path).root, new PrivateFolderList(PrivateListState.Read, [join(home.path, "shop")])));
  }

  @TestMethod
  public async countsAFolderItCantFollowAsPrivate(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));

    Assert.isTrue(await reader.isPrivateAsync(join(home.path, "with\0nothing"), new PrivateFolderList(PrivateListState.Read, [join(home.path, "shop")])));
  }

  @TestMethod
  @onWindows
  public async takesAPathOnADriveThatIsntThereAsItIsWritten(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const letter = [..."QRSTUVWXYZ"].find(t => !PrivateFolderReaderTests.hasDrive(t)) ?? "Q";
    const list = new PrivateFolderList(PrivateListState.Read, [`${letter}:\\Work\\Shop`]);

    Assert.isTrue(await reader.isPrivateAsync(`${letter.toLowerCase()}:\\work\\shop\\src`, list));
    Assert.isFalse(await reader.isPrivateAsync(home.path, list));
  }

  @TestMethod
  public async readsTheFoldersThatWereFreedAndSkipsWhatIsNone(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const shop = join(home.path, "shop");
    const freed = [{ folder: shop, at: "2026-12-29T08:00:00.000Z" }, { folder: "shop", at: "now" }, { folder: shop }, { folder: 7, at: "now" }, "shop"];
    writeFileSync(reader.file, JSON.stringify({ version: 1, folders: [], freed }));
    const list = await reader.readAsync();
    writeFileSync(reader.file, JSON.stringify({ version: 1, folders: [], freed: "shop" }));
    const other = await reader.readAsync();

    Assert.areEqual(`${shop} 2026-12-29T08:00:00.000Z`, list.freed.map(t => `${t.folder} ${t.at}`).join());
    Assert.areEqual("Read 0", `${other.state} ${other.freed.length}`);
  }

  @TestMethod
  public async tellsOneFolderFromAnotherThatHoldsIt(): Promise<void> {
    using home = new TemporaryDataDirectory();
    const reader = new PrivateFolderReader(join(home.path, "teamrun", "modules", "teamrun"));
    const [shop, inside] = [join(home.path, "shop"), join(home.path, "shop", "src")];

    Assert.areEqual("true,false,true,false", [await reader.holdsAsync(shop, inside), await reader.holdsAsync(inside, shop),
      await reader.isSameAsync(shop, shop), await reader.isSameAsync(shop, inside)].join());
  }

  private static hasDrive(letter: string): boolean {
    return existsSync(`${letter}:\\`);
  }
}
