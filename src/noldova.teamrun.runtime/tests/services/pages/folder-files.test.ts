/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs, { renameSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { mock } from "node:test";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { HeldDatabases } from "@noldova/teamrun.core";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class FolderFilesTests {
  @TestMethod
  public async refusesAnImageAndAPageReplacedByAnotherFileOrGrownOrGoneBetweenTheCheckAndTheRead(): Promise<void> {
    using pages = new PagesHarness();
    const image = "Refused The page names images TeamRun can't keep in it: a.png couldn't be read, or changed while TeamRun read it. "
      + "Keep each image in the chat's folders and name it by its path from the page, such as shots/before.png.";
    const page = "Refused The file couldn't be read, or changed while TeamRun read it. Show it again.";
    const outside = pages.directory.resolve("outside");

    for (const [name, refusal] of [["a.png", image], ["a.html", page]] as const) {
      pages.file("a.png", "one");
      const html = pages.file("a.html", "<img src=\"a.png\">");
      const file = name === "a.html" ? html : pages.file(name, "one");
      const size = fs.statSync(file).size;

      writeFileSync(outside, "b".repeat(size));
      Assert.areEqual(refusal, await FolderFilesTests.shownAsync(pages, name, () => renameSync(outside, file)));
      pages.file("a.html", "<img src=\"a.png\">");
      Assert.areEqual(refusal, await FolderFilesTests.shownAsync(pages, name, () => writeFileSync(file, "b".repeat(size + 1))));
      pages.file("a.html", "<img src=\"a.png\">");
      Assert.areEqual(refusal, await FolderFilesTests.shownAsync(pages, name, () => renameSync(file, outside)));
    }
    pages.file("a.png", "one");
    pages.file("a.html", "<img src=\"a.png\">");
    Assert.areEqual("Taken", await FolderFilesTests.shownAsync(pages, "a.png", () => undefined));
  }

  @TestMethod
  public async refusesAnImageAndAPageThatAreDatabasesTheAppHoldsOpen(): Promise<void> {
    using pages = new PagesHarness();
    const image = pages.file("a.png", "one");
    const page = pages.file("a.html", "<img src=\"a.png\">");
    const outcomes: string[] = [];

    for (const file of [image, page]) {
      using _ = new HeldDatabases(() => [file]);
      outcomes.push(await pages.outcomeAsync(PagesHarness.show, { path: "a.html", title: "A" }));
    }
    outcomes.push(await pages.outcomeAsync(PagesHarness.show, { path: "a.html", title: "A" }));

    Assert.areEqual([
      "Refused The page names images TeamRun can't keep in it: a.png couldn't be read, or changed while TeamRun read it. "
        + "Keep each image in the chat's folders and name it by its path from the page, such as shots/before.png.",
      "Refused The file couldn't be read, or changed while TeamRun read it. Show it again.",
      "Taken"
    ].join("\n"), outcomes.join("\n"));
  }

  private static async shownAsync(pages: PagesHarness, name: string, change: () => void): Promise<string> {
    const original = fs.openSync;
    const open = mock.method(fs, "openSync", (...args: Parameters<typeof original>): number => {
      if (String(args[0]).endsWith(name))
        change();
      return original(...args);
    });
    syncBuiltinESMExports();
    try {
      return await pages.outcomeAsync(PagesHarness.show, { path: "a.html", title: "A" });
    }
    finally {
      open.mock.restore();
      syncBuiltinESMExports();
    }
  }
}
