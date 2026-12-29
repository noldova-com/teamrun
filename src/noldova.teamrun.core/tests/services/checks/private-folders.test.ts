/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PrivateFolderReader, PrivateFolders } from "@noldova/teamrun.core";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { PrivateFolderHost } from "../../fixtures/private-folder-host.fixture.js";

@TestClass
export class PrivateFoldersTests {
  @TestMethod
  public async asksNothingAndWritesNothingWithoutAList(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);

    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
    Assert.throws(() => readFileSync(file), Error);
  }

  @TestMethod
  public async keepsAFolderPrivateThatLeftTheListWithoutAClickAlsoAfterARestart(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    const listed = await PrivateFoldersTests.standingAsync(folders, shop);
    PrivateFoldersTests.write(file, []);

    const inside = await PrivateFoldersTests.standingAsync(folders, join(shop, "src"));
    const around = await PrivateFoldersTests.standingAsync(folders, realpathSync(host.directory.home));
    const again = await PrivateFoldersTests.standingAsync(new PrivateFolders(host.context, host.timer), shop);

    Assert.areEqual("Private", listed);
    Assert.areEqual(`Asked ${shop}|Asked ${shop}|Asked ${shop}`, [inside, around, again].join("|"));
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, garden));
  }

  @TestMethod
  public async putsAFolderBackOrLetsItGoAsThePersonAnswers(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(shop);
    PrivateFoldersTests.write(file, []);

    await folders.keepAsync((await folders.standingOfAsync(shop)).gone);
    const kept = await PrivateFoldersTests.standingAsync(folders, shop);
    PrivateFoldersTests.write(file, []);
    await folders.freeAsync((await folders.standingOfAsync(shop)).gone);
    const freed = await PrivateFoldersTests.standingAsync(folders, shop);
    PrivateFoldersTests.write(file, []);
    const later = await PrivateFoldersTests.standingAsync(folders, shop);

    Assert.areEqual("Private|Open|Open", [kept, freed, later].join("|"));
  }

  @TestMethod
  public async letsNoFolderGoThatAnotherWindowPutBackMeanwhile(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const [first, second] = [places.foldersOf(host), places.foldersOf(host)];
    PrivateFoldersTests.write(file, [shop]);
    await first.standingOfAsync(shop);
    PrivateFoldersTests.write(file, []);
    const [mine, theirs] = [(await first.standingOfAsync(shop)).gone, (await second.standingOfAsync(shop)).gone];

    await second.keepAsync(theirs);
    const refused = await Assert.throwsAsync(() => first.freeAsync(mine), ServiceException);
    const kept = await PrivateFoldersTests.standingAsync(first, shop);
    rmSync(file);
    const gone = await Assert.throwsAsync(() => first.freeAsync(mine), ServiceException);

    Assert.areEqual("The list of private folders changed meanwhile. Please look at the question again.", refused.message);
    Assert.areEqual(refused.message, gone.message);
    Assert.areEqual("Private|Private", [kept, await PrivateFoldersTests.standingAsync(second, shop)].join("|"));
  }

  @TestMethod
  public async letsAFolderGoOnceWhenTwoWindowsAnswerTheSame(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(shop);
    PrivateFoldersTests.write(file, []);
    const { gone } = await folders.standingOfAsync(shop);

    await folders.freeAsync(gone);
    const written = readFileSync(file, "utf8");
    await places.foldersOf(host).freeAsync(gone);

    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  @TestMethod
  public async looksAgainWhenTheListChangedWhileItLooked(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [garden]);
    const goneAsync: (this: PrivateFolders, ...values: unknown[]) => Promise<readonly string[]> = Reflect.get(PrivateFolders.prototype, "goneAsync");
    Reflect.set(folders, "goneAsync", (...values: unknown[]) => {
      PrivateFoldersTests.write(file, [garden, shop]);
      return goneAsync.apply(folders, values);
    });

    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, shop));
  }

  @TestMethod
  @TestData(false, "Unreadable", 5)
  @TestData(true, "stopped", 1)
  public async endsItsLooksAtAListThatChangesEachTime(stops: boolean, ending: string, count: number): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [garden]);
    const goneAsync: (this: PrivateFolders, ...values: unknown[]) => Promise<readonly string[]> = Reflect.get(PrivateFolders.prototype, "goneAsync");
    const stop = new AbortController();
    let looks = 0;
    Reflect.set(folders, "goneAsync", (...values: unknown[]) => {
      looks++;
      PrivateFoldersTests.write(file, Array.from({ length: looks + 1 }, () => garden));
      if (stops)
        stop.abort(new Error("stopped"));
      return goneAsync.apply(folders, values);
    });

    const ended = await folders.standingOfAsync(shop, stop.signal).then(t => t.state, (error: unknown) => error instanceof Error ? error.message : null);

    Assert.areEqual(`${ending} ${count}`, `${String(ended)} ${looks}`);
  }

  @TestMethod
  public async asksNothingAboutAFolderThatAClickTookOff(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(shop);
    PrivateFoldersTests.write(file, [], [{ folder: shop, at: "2026-12-29T10:00:00.000Z" }]);

    const marked = await PrivateFoldersTests.standingAsync(folders, shop);
    PrivateFoldersTests.write(file, []);

    Assert.areEqual("Open|Open", [marked, await PrivateFoldersTests.standingAsync(folders, shop)].join("|"));
  }

  @TestMethod
  public async asksNothingWhileAnotherEntryStillCoversTheFolder(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [join(shop, "src"), shop]);
    await folders.standingOfAsync(shop);
    PrivateFoldersTests.write(file, [shop]);

    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, join(shop, "src")));
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, garden));
  }

  @TestMethod
  public async putsAListThatIsGoneBackAsItWas(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(garden);
    rmSync(file);

    const standings = [await PrivateFoldersTests.standingAsync(folders, shop), await PrivateFoldersTests.standingAsync(folders, garden)];

    Assert.areEqual("Private|Open", standings.join("|"));
    Assert.areEqual(shop, (await new PrivateFolderReader(host.directory.path).readAsync()).folders.join());
  }

  @TestMethod
  @TestData("half a file")
  @TestData("a gone list that can't be made again")
  public async countsEveryFolderAsPrivateWhenItCantTell(what: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(shop);
    if (what === "half a file")
      writeFileSync(file, "{ \"version\"");
    else {
      rmSync(file);
      mkdirSync(`${file}.lock`);
      host.timer.jump(1);
    }
    const standing = PrivateFoldersTests.standingAsync(folders, garden);
    for (let step = 0; what !== "half a file" && step < 40; step++) {
      await host.timer.delayed;
      host.timer.advance(50);
    }

    Assert.areEqual("Unreadable", await standing);
  }

  @TestMethod
  public async countsAFolderAsPrivateWhenItsPathCantBeRead(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.standingOfAsync(shop);
    PrivateFoldersTests.write(file, []);

    Assert.areEqual("Unreadable", await PrivateFoldersTests.standingAsync(folders, `${shop}\0`));
  }

  @TestMethod
  public async readsTheWholeListWithEachFolderToAskAbout(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    const none = await folders.readAsync();
    PrivateFoldersTests.write(file, [shop, garden, `${shop}/../shop`]);
    const listed = await folders.readAsync();
    PrivateFoldersTests.write(file, [garden]);

    const left = await folders.readAsync();

    Assert.areEqual(JSON.stringify({ isReadable: true, folders: [], goneFolders: [] }), JSON.stringify(none));
    Assert.areEqual(JSON.stringify({ isReadable: true, folders: [shop, garden], goneFolders: [] }), JSON.stringify(listed));
    Assert.areEqual(JSON.stringify({ isReadable: true, folders: [garden], goneFolders: [shop] }), JSON.stringify(left));
  }

  @TestMethod
  @TestData("half a file")
  @TestData("a path that can't be followed")
  @TestData("a list that changes each time")
  public async saysWhenItCantReadTheWholeList(what: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, what === "a path that can't be followed" ? [garden, `${shop}\0`] : [garden]);
    if (what === "half a file")
      writeFileSync(file, "{ \"version\"");
    let looks = 0;
    if (what === "a list that changes each time") {
      const goneAsync: (this: PrivateFolders, ...values: unknown[]) => Promise<readonly string[]> = Reflect.get(PrivateFolders.prototype, "goneAsync");
      Reflect.set(folders, "goneAsync", (...values: unknown[]) => {
        looks++;
        PrivateFoldersTests.write(file, Array.from({ length: looks + 1 }, () => garden));
        return goneAsync.apply(folders, values);
      });
    }

    const read = await folders.readAsync();

    Assert.areEqual(JSON.stringify({ isReadable: false, folders: [], goneFolders: [] }), JSON.stringify(read));
    Assert.areEqual(what === "a list that changes each time" ? 5 : 0, looks);
  }

  @TestMethod
  public async takesAFolderOffTheListWithoutAQuestionAndRefusesOneThatLeftItMeanwhile(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop, garden]);
    await folders.readAsync();

    await folders.removeAsync([shop]);
    const after = await folders.readAsync();
    const written = readFileSync(file, "utf8");
    const refused = await Assert.throwsAsync(() => folders.removeAsync([shop]), ServiceException);

    Assert.areEqual(JSON.stringify({ isReadable: true, folders: [garden], goneFolders: [] }), JSON.stringify(after));
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, garden));
    Assert.areEqual("This folder left the list meanwhile. Please look at the list again.", refused.message);
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  private static write(file: string, folders: readonly string[], freed: readonly object[] = []): void {
    writeFileSync(file, JSON.stringify({ version: 1, folders, freed }));
  }

  private static async standingAsync(folders: PrivateFolders, folder: string): Promise<string> {
    const { state, gone } = await folders.standingOfAsync(folder);
    return [state, ...gone].join(" ");
  }
}
