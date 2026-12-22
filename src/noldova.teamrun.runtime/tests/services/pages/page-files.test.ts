/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class PageFilesTests {
  @TestMethod
  public async writesEachPagesCopyAsItsIdDotHtmlInItsChatsFolderUnderPages(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");

    const first = await pages.showAsync("a.html", "c1");
    const second = await pages.showAsync("a.html", "c2");

    Assert.areEqual(join(pages.data, "pages", "c1", `${first}.html`), pages.copyOf("c1", first));
    Assert.areEqual("<p>a</p>|<p>a</p>", [readFileSync(pages.copyOf("c1", first), "utf8"), readFileSync(pages.copyOf("c2", second), "utf8")].join("|"));
  }

  @TestMethod
  public async removesAChatsWholeFolderAndLeavesTheOtherChats(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const first = await pages.showAsync("a.html", "c1");
    const second = await pages.showAsync("a.html", "c2");
    writeFileSync(join(pages.data, "pages", "c1", "left.txt"), "left");

    await pages.pages.removeChatAsync("c1");

    Assert.isFalse(existsSync(join(pages.data, "pages", "c1")));
    Assert.isFalse(existsSync(pages.copyOf("c1", first)));
    Assert.isTrue(existsSync(pages.copyOf("c2", second)));
  }

  @TestMethod
  public async sweepsADeletedChatsFolderWithNoSavedPageAndKeepsAnUnknownChatsAndLooseFiles(): Promise<void> {
    using pages = new PagesHarness();
    for (const chatId of ["gone", "unknown"]) {
      mkdirSync(join(pages.data, "pages", chatId), { recursive: true });
      writeFileSync(join(pages.data, "pages", chatId, "x.html"), "x");
    }
    writeFileSync(join(pages.data, "pages", "loose.html"), "loose");
    pages.host.deleted = ["gone"];

    await pages.pages.sweepAsync();

    Assert.isFalse(existsSync(join(pages.data, "pages", "gone")));
    Assert.isTrue(existsSync(join(pages.data, "pages", "unknown", "x.html")));
    Assert.isTrue(existsSync(join(pages.data, "pages", "loose.html")));
    Assert.areEqual(0, pages.lines.length + pages.host.deleted.length);
  }

  @TestMethod
  public async sweepsNothingWhileNoPageWasEverWritten(): Promise<void> {
    using pages = new PagesHarness();

    await pages.pages.sweepAsync();

    Assert.areEqual(0, pages.lines.length);
  }
}
