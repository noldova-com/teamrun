/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { PageVersionMove } from "@noldova/teamrun.runtime";

import { PagesHarness } from "../fixtures/pages-harness.fixture.js";

@TestClass
export class PageVersionMoveTests {
  private static readonly ROWS: string = Array.from({ length: 400 }, (_, i) => `<tr><td>Row ${i}</td><td>${(i * 7919) % 1000}</td></tr>`).join("\n");
  private static readonly SIZES: string = "SELECT version, base, length(html) AS html, length(packed) AS packed FROM pageVersions ORDER BY version";

  @TestMethod
  public async packsEveryOlderVersionAndReadsEachAsItWas(): Promise<void> {
    using pages = new PagesHarness();
    const id = await PageVersionMoveTests.showAsync(pages);
    await PageVersionMoveTests.editAsync(pages, id, 1, 25);
    const before = await PageVersionMoveTests.readAsync(pages, id, 1, 25);

    await PageVersionMoveTests.finishAsync(pages);

    const packed = pages.database.readAll(PageVersionMoveTests.SIZES);
    Assert.areEqual(before.join("|"), (await PageVersionMoveTests.readAsync(pages, id, 1, 25)).join("|"));
    Assert.areEqual(PageVersionMoveTests.htmlOf(7), before[6]);
    Assert.areEqual([...Array<string>(9).fill("10"), "whole", ...Array<string>(9).fill("20"), ...Array<string>(6).fill("whole")].join(","),
      packed.map(t => String(t["base"] ?? "whole")).join(","));
    Assert.areEqual("25", packed.filter(t => t["packed"] === null).map(t => String(t["version"])).join(","));
    Assert.areEqual("25", packed.filter(t => t["html"] !== 0).map(t => String(t["version"])).join(","));
    Assert.isTrue(Number(packed[8]?.["packed"]) * 5 < Number(packed[9]?.["packed"]), JSON.stringify(packed));
    Assert.isFalse(await new PageVersionMove(pages.connection, pages.pages).moveNextAsync());
  }

  @TestMethod
  public async packsVersionsAgainOnceTheOneTheyAreComparedWithIsThere(): Promise<void> {
    using pages = new PagesHarness();
    const id = await PageVersionMoveTests.showAsync(pages);
    await PageVersionMoveTests.editAsync(pages, id, 1, 5);
    await PageVersionMoveTests.finishAsync(pages);
    const early = pages.database.readAll(PageVersionMoveTests.SIZES);

    await PageVersionMoveTests.editAsync(pages, id, 5, 11);
    await PageVersionMoveTests.finishAsync(pages);

    const late = pages.database.readAll(PageVersionMoveTests.SIZES);
    Assert.isTrue(early.every(t => t["base"] === null));
    Assert.areEqual([...Array<string>(9).fill("10"), "whole", "whole"].join(","), late.map(t => String(t["base"] ?? "whole")).join(","));
    Assert.areEqual(Array.from({ length: 11 }, (_, i) => PageVersionMoveTests.htmlOf(i + 1)).join("|"),
      (await PageVersionMoveTests.readAsync(pages, id, 1, 11)).join("|"));
  }

  @TestMethod
  public async goesOnAfterTheVersionPackedLastWithoutLookingAtTheOnesBefore(): Promise<void> {
    using pages = new PagesHarness();
    const id = await PageVersionMoveTests.showAsync(pages);
    await PageVersionMoveTests.editAsync(pages, id, 1, 5);
    const move = new PageVersionMove(pages.connection, pages.pages);
    await move.moveNextAsync();
    await move.moveNextAsync();
    pages.database.run("UPDATE pageVersions SET packed = NULL WHERE version = 1");

    const taken = [await move.moveNextAsync(), await move.moveNextAsync(), await move.moveNextAsync()];

    const left = pages.database.readAll(PageVersionMoveTests.SIZES).filter(t => t["packed"] === null).map(t => t["version"]);
    Assert.areEqual("true,true,false", taken.join());
    Assert.areEqual("1,5", left.join());
  }

  @TestMethod
  public async endsAtOnceWithoutAPage(): Promise<void> {
    using pages = new PagesHarness();

    Assert.isFalse(await new PageVersionMove(pages.connection, pages.pages).moveNextAsync());
  }

  @TestMethod
  public async looksThroughPackedVersionsInPartsUntilItFindsOneToPack(): Promise<void> {
    using pages = new PagesHarness();
    pages.database.run("INSERT INTO pages (id, chatId, json, updatedAt) VALUES ('old', 'other', '{}', '2026-12-27T00:00:00.000Z')");
    pages.database.run("INSERT INTO pageVersions (pageId, version, chatId, json, html, createdAt, base, packed) "
      + "WITH RECURSIVE n (v) AS (SELECT 1 UNION ALL SELECT v + 1 FROM n WHERE v < 600) SELECT 'old', v, 'other', '{}', '', '2026-12-27T00:00:00.000Z', 10, x'00' FROM n");
    const id = await PageVersionMoveTests.showAsync(pages);
    await PageVersionMoveTests.editAsync(pages, id, 1, 2);
    const move = new PageVersionMove(pages.connection, pages.pages);

    const taken = [await move.moveNextAsync(), await move.moveNextAsync()];
    const early = pages.database.readAll("SELECT version FROM pageVersions WHERE pageId <> 'old' AND packed IS NOT NULL").length;
    taken.push(await move.moveNextAsync(), await move.moveNextAsync());

    Assert.areEqual("true,true,true,false", taken.join());
    Assert.areEqual(0, early);
    Assert.areEqual("1", pages.database.readAll("SELECT version FROM pageVersions WHERE pageId <> 'old' AND packed IS NOT NULL").map(t => String(t["version"])).join());
  }

  @TestMethod
  public async readsTheRestAfterTheOldestVersionsWent(): Promise<void> {
    using pages = new PagesHarness();
    const id = await PageVersionMoveTests.showAsync(pages);
    await PageVersionMoveTests.editAsync(pages, id, 1, 12);
    await PageVersionMoveTests.finishAsync(pages);

    await PageVersionMoveTests.editAsync(pages, id, 12, 55);

    Assert.areEqual(6, pages.database.readAll(PageVersionMoveTests.SIZES)[0]?.["version"]);
    Assert.areEqual(Array.from({ length: 50 }, (_, i) => PageVersionMoveTests.htmlOf(i + 6)).join("|"),
      (await PageVersionMoveTests.readAsync(pages, id, 6, 55)).join("|"));
  }

  private static htmlOf(version: number): string {
    return PageVersionMoveTests.ROWS.replace(`Row ${version * 7}<`, `Zeile ${version} \u00e9\u{1f600}<`);
  }

  private static showAsync(pages: PagesHarness): Promise<string> {
    pages.file("a.html", PageVersionMoveTests.htmlOf(1));
    return pages.showAsync();
  }

  private static async editAsync(pages: PagesHarness, id: string, from: number, to: number): Promise<void> {
    for (let version = from; version < to; version++)
      await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: version, html: PageVersionMoveTests.htmlOf(version + 1) });
  }

  private static async readAsync(pages: PagesHarness, id: string, from: number, to: number): Promise<readonly string[]> {
    const versions: string[] = [];
    for (let version = from; version <= to; version++)
      versions.push((await pages.callAsync(PagesHarness.read, { page_id: id, version })).readString("html"));
    return versions;
  }

  private static async finishAsync(pages: PagesHarness): Promise<void> {
    const move = new PageVersionMove(pages.connection, pages.pages);
    let isLeft = true;
    while (isLeft)
      isLeft = await move.moveNextAsync();
  }
}
