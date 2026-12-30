/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { PrivateFolderReader, PrivateFolders } from "@noldova/teamrun.core";
import { ErrorCode, PrivateFolder, PrivateFoldersPayload } from "@noldova/teamrun.protocol";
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

    const asked = new PrivateFolder(shop, shop, [shop]);
    await folders.keepAsync(asked);
    const kept = await PrivateFoldersTests.standingAsync(folders, shop);
    PrivateFoldersTests.write(file, []);
    await folders.standingOfAsync(shop);
    await folders.freeAsync(asked);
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
    const mine = new PrivateFolder(shop, shop, [shop]);

    await second.keepAsync(mine);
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
    await folders.standingOfAsync(shop);
    const gone = new PrivateFolder(shop, shop, [shop]);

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
  @TestData("a folder listed again that can't be noted")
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
      if (what === "a gone list that can't be made again")
        rmSync(file);
      else
        PrivateFoldersTests.write(file, [shop], [{ folder: shop, at: "2026-12-29T10:00:00.000Z" }]);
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
    const [first, second] = [new PrivateFolder(shop, shop, [shop, `${shop}/../shop`]), new PrivateFolder(garden, garden, [garden])];
    Assert.areEqual(JSON.stringify(new PrivateFoldersPayload(true, [first, second])), JSON.stringify(listed));
    Assert.areEqual(JSON.stringify(new PrivateFoldersPayload(true, [second], [first])), JSON.stringify(left));
  }

  @TestMethod
  @TestData("half a file")
  @TestData("a path that can't be followed")
  @TestData("only a path that can't be followed")
  @TestData("a list that changes each time")
  public async saysWhenItCantReadTheWholeList(what: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [...what.startsWith("only") ? [] : [garden], ...what.endsWith("followed") ? [`${shop}\0`] : []]);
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

    const row = new PrivateFolder(shop, shop, [shop]);
    await folders.removeAsync(row);
    const after = await folders.readAsync();
    const written = readFileSync(file, "utf8");
    const refused = await Assert.throwsAsync(() => folders.removeAsync(row), ServiceException);

    Assert.areEqual(JSON.stringify(new PrivateFoldersPayload(true, [new PrivateFolder(garden, garden, [garden])])), JSON.stringify(after));
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, garden));
    Assert.areEqual("This folder or the list changed meanwhile. Please look at the list again.", refused.message);
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  @TestMethod
  public async writesNothingToAListWithAPathItCantFollow(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [`${shop}\0`]);
    const written = readFileSync(file, "utf8");

    const refused = await Assert.throwsAsync(() => folders.addAsync([garden]), ServiceException);

    Assert.areEqual(ErrorCode.Unavailable, refused.info.name);
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  @TestMethod
  public async asksByTheNameThePersonAddedNotByThePlaceItLeadsTo(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    const link = `${shop}-link`;
    mkdirSync(shop);
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);

    const gone = (await folders.readAsync()).goneFolders;

    Assert.areEqual(`${link} ${realpathSync(shop)}`, gone.map(t => `${t.folder} ${t.place}`).join());
  }

  @TestMethod
  @TestData("keep")
  @TestData("free")
  public async refusesAnAnswerOnceTheLinkLeadsElsewhere(answer: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    const link = `${shop}-link`;
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);
    const [asked] = (await folders.readAsync()).goneFolders;
    Assert.isDefined(asked);
    unlinkSync(link);
    symlinkSync(garden, link, "junction");
    const written = readFileSync(file, "utf8");

    const refused = await Assert.throwsAsync(() => answer === "keep" ? folders.keepAsync(asked) : folders.freeAsync(asked), ServiceException);

    Assert.areEqual(`${shop} Conflict`, `${asked.place} ${refused.info.name}`);
    Assert.areEqual(written, readFileSync(file, "utf8"));
    Assert.areEqual(`Asked ${link}`, await PrivateFoldersTests.standingAsync(places.foldersOf(host), garden));
  }

  @TestMethod
  @TestData("keep")
  @TestData("free")
  public async refusesAnAnswerOnceAnotherEntryJoinedTheQuestion(answer: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    const links = [`${shop}-one`, `${shop}-two`];
    mkdirSync(shop);
    links.forEach(t => symlinkSync(shop, t, "junction"));
    PrivateFoldersTests.write(file, links.slice(0, 1));
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);
    const [asked] = (await folders.readAsync()).goneFolders;
    Assert.isDefined(asked);
    PrivateFoldersTests.write(file, links.slice(1));
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);
    const written = readFileSync(file, "utf8");

    const refused = await Assert.throwsAsync(() => answer === "keep" ? folders.keepAsync(asked) : folders.freeAsync(asked), ServiceException);
    const unchanged = readFileSync(file, "utf8");
    const [now, ...others] = (await folders.readAsync()).goneFolders;
    Assert.isDefined(now);
    await (answer === "keep" ? folders.keepAsync(now) : folders.freeAsync(now));

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(written, unchanged);
    Assert.areEqual(`${links.join()} 0`, `${links.filter(t => now.entries.includes(t)).join()} ${others.length}`);
    Assert.areEqual(answer === "keep" ? "Private" : "Open", await PrivateFoldersTests.standingAsync(folders, shop));
  }

  @TestMethod
  public async keepsAFolderOnceWhenTwoWindowsAnswerTheSameButNotAfterItWasLetGo(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);
    const [asked] = (await folders.readAsync()).goneFolders;
    Assert.isDefined(asked);

    await folders.keepAsync(asked);
    const written = readFileSync(file, "utf8");
    await places.foldersOf(host).keepAsync(asked);
    const again = readFileSync(file, "utf8");
    const [row] = (await folders.readAsync()).folders;
    Assert.isDefined(row);
    await folders.removeAsync(row);
    const refused = await Assert.throwsAsync(() => folders.keepAsync(asked), ServiceException);

    Assert.areEqual(written, again);
    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
  }

  @TestMethod
  public async asksAboutEveryEntryOfAPlaceThatOnlyOneOfThemTouches(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    const link = join(garden, "shop");
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link, shop]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);

    const { gone: [asked, ...others] } = await folders.standingOfAsync(garden);
    Assert.isDefined(asked);
    await folders.freeAsync(asked);

    Assert.areEqual(`${link},${shop} 0`, `${asked.entries.join()} ${others.length}`);
    Assert.areEqual("Open Open", [await PrivateFoldersTests.standingAsync(folders, garden), await PrivateFoldersTests.standingAsync(folders, shop)].join(" "));
  }

  @TestMethod
  @TestData("add")
  @TestData("remove")
  public async writesNothingWhenAQuestionsPathCantBeFollowedOnceItsTurnComes(change: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop, garden]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, [garden]);
    const written = readFileSync(file, "utf8");
    writeFileSync(`${file}.lock`, "another app");

    const refusal = Assert.throwsAsync(() => change === "add" ? folders.addAsync([`${garden}-two`])
      : folders.removeAsync(new PrivateFolder(garden, garden, [garden])), ServiceException);
    await host.timer.delayed;
    symlinkSync(shop, shop, "junction");
    rmSync(`${file}.lock`);
    host.timer.advance(50);
    const refused = await refusal;

    Assert.areEqual(ErrorCode.Unavailable, refused.info.name);
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  @TestMethod
  public async cantReadOrChangeTheListWhileItCantFollowTheOneFolderToAskAbout(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const folders = places.foldersOf(host);
    symlinkSync(shop, shop, "junction");
    PrivateFoldersTests.write(file, [shop]);
    await folders.readAsync();
    PrivateFoldersTests.write(file, []);

    const { isReadable } = await folders.readAsync();
    const written = readFileSync(file, "utf8");
    const row = new PrivateFolder(shop, shop, [shop]);
    const refused: string[] = [];
    for (const changeAsync of [() => folders.addAsync([garden]), () => folders.freeAsync(row), () => folders.keepAsync(row), () => folders.removeAsync(row)])
      refused.push((await Assert.throwsAsync(changeAsync, ServiceException)).info.name);

    Assert.isFalse(isReadable);
    Assert.areEqual("Unavailable Unavailable Unavailable Unavailable", refused.join(" "));
    Assert.areEqual(written, readFileSync(file, "utf8"));
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async removesNothingOnceALinkOfTheRowLeadsElsewhere(joins: boolean): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const link = `${shop}-link`;
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(joins ? shop : garden, link, "junction");
    PrivateFoldersTests.write(file, [link, garden]);
    const folders = places.foldersOf(host);
    const shown = (await folders.readAsync()).folders;
    unlinkSync(link);
    symlinkSync(joins ? garden : shop, link, "junction");

    const refused = await Assert.throwsAsync(async () => {
      for (const row of shown)
        await folders.removeAsync(row);
    }, ServiceException);
    const again = places.foldersOf(host);

    Assert.areEqual(joins ? 2 : 1, shown.length);
    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual(`${link},${garden}`, (await places.reader.readAsync()).folders.join());
    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(again, garden));
  }

  @TestMethod
  public async removesNothingOnceTheRowHasAnotherEntry(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop } = places;
    const folders = places.foldersOf(host);
    PrivateFoldersTests.write(file, [shop]);
    const [row] = (await folders.readAsync()).folders;
    Assert.isDefined(row);
    PrivateFoldersTests.write(file, [shop, `${shop}/../shop`]);

    const refused = await Assert.throwsAsync(() => folders.removeAsync(row), ServiceException);

    Assert.areEqual(ErrorCode.Conflict, refused.info.name);
    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, shop));
  }

  @TestMethod
  @TestData("caf\u00e9", "cafe\u0301")
  @TestData("Archive", "archive")
  public async keepsNamesApartThatOnlyLookTheSame(one: string, other: string): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file } = places;
    const home = realpathSync(host.directory.home);
    const [first, second] = [join(home, one), join(home, other)];
    if (process.platform === "linux")
      [first, second].forEach(t => mkdirSync(t));
    PrivateFoldersTests.write(file, [first, second]);
    const folders = places.foldersOf(host);
    const rows = (await folders.readAsync()).folders;

    await folders.removeAsync(new PrivateFolder(first, first, [first]));
    const { folders: left, freed } = await places.reader.readAsync();
    const standing = await PrivateFoldersTests.standingAsync(places.foldersOf(host), second);
    PrivateFoldersTests.write(file, [], [...freed]);
    const asked = (await folders.readAsync()).goneFolders;

    Assert.areEqual(JSON.stringify([[first], [second]]), JSON.stringify(rows.map(t => t.entries)));
    Assert.areEqual(second, left.join());
    Assert.areEqual("Private", standing);
    Assert.areEqual(second, asked.map(t => t.folder).join());
  }

  @TestMethod
  public async asksAboutTheFolderALinkOnTheListLedToBefore(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const link = `${shop}-link`;
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link]);
    await places.foldersOf(host).readAsync();
    unlinkSync(link);
    symlinkSync(garden, link, "junction");

    const folders = places.foldersOf(host);
    const standings = [await PrivateFoldersTests.standingAsync(folders, shop), await PrivateFoldersTests.standingAsync(folders, garden)];
    const [asked] = (await folders.readAsync()).goneFolders;
    Assert.isDefined(asked);
    await folders.freeAsync(asked);

    Assert.areEqual(`Asked ${shop}|Private`, standings.join("|"));
    Assert.areEqual("Open", await PrivateFoldersTests.standingAsync(folders, shop));
    Assert.areEqual("Private", await PrivateFoldersTests.standingAsync(folders, garden));
  }

  @TestMethod
  public async asksAboutAFolderTakenOffBeforeThatALinkOnTheListLedToSince(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const link = `${shop}-link`;
    [shop, garden].forEach(t => mkdirSync(t));
    PrivateFoldersTests.write(file, [shop, garden]);
    const folders = places.foldersOf(host);
    await folders.readAsync();
    await folders.removeAsync(new PrivateFolder(shop, shop, [shop]));
    await folders.removeAsync(new PrivateFolder(garden, garden, [garden]));
    const off = await PrivateFoldersTests.standingAsync(folders, shop);
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link], [...(await places.reader.readAsync()).freed]);
    const led = await PrivateFoldersTests.standingAsync(folders, shop);
    const { freed } = await places.reader.readAsync();
    unlinkSync(link);
    symlinkSync(garden, link, "junction");

    const after = await PrivateFoldersTests.standingAsync(places.foldersOf(host), shop);

    Assert.areEqual(`Open|Private|Asked ${shop}`, [off, led, after].join("|"));
    Assert.areEqual(garden, freed.map(t => t.folder).join());
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async remembersWhereALinkLedWhileAnotherPathCouldntBeFollowed(isFreed: boolean): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const [link, loop] = [`${shop}-link`, `${shop}-loop`];
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(shop, link, "junction");
    symlinkSync(loop, loop, "junction");
    PrivateFoldersTests.write(file, [link, loop], isFreed ? [{ folder: shop, at: "2026-12-29T10:00:00.000Z" }] : []);

    const { isReadable } = await places.foldersOf(host).readAsync();
    [link, loop].forEach(t => unlinkSync(t));
    symlinkSync(garden, link, "junction");
    const standing = await PrivateFoldersTests.standingAsync(places.foldersOf(host), shop);

    Assert.isFalse(isReadable);
    Assert.areEqual(`Asked ${shop}`, standing);
  }

  @TestMethod
  public async asksAboutAFolderEvenWhenARemovedLinkLeadsThereNow(): Promise<void> {
    await using host = await CoreHost.createInDataRootAsync();
    const places = new PrivateFolderHost(host.directory);
    const { file, shop, garden } = places;
    const link = `${shop}-link`;
    [shop, garden].forEach(t => mkdirSync(t));
    symlinkSync(shop, link, "junction");
    PrivateFoldersTests.write(file, [link, garden]);
    const folders = places.foldersOf(host);
    await folders.readAsync();
    await folders.removeAsync(new PrivateFolder(link, shop, [link]));
    const { freed } = await places.reader.readAsync();
    unlinkSync(link);
    symlinkSync(garden, link, "junction");
    PrivateFoldersTests.write(file, [], [...freed]);

    Assert.areEqual(garden, (await folders.readAsync()).goneFolders.map(t => t.folder).join());
  }

  private static write(file: string, folders: readonly string[], freed: readonly object[] = []): void {
    writeFileSync(file, JSON.stringify({ version: 1, folders, freed }));
  }

  private static async standingAsync(folders: PrivateFolders, folder: string): Promise<string> {
    const { state, gone } = await folders.standingOfAsync(folder);
    return [state, ...gone.map(t => t.folder)].join(" ");
  }
}
