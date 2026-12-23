/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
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
  public async keepsThePagesOfAChatThatIsThereAgainAndForgetsItsRemoval(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const page = await pages.showAsync("a.html", "c1");
    pages.host.deleted = ["c1"];
    pages.host.chats = ["c1"];

    await pages.pages.sweepAsync();

    Assert.isTrue(existsSync(pages.copyOf("c1", page)));
    Assert.areEqual(0, pages.lines.length + pages.host.deleted.length);
  }

  @TestMethod
  public async removesADeletedChatsPagesFromAPagesFolderThePersonLinkedElsewhere(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const first = await pages.showAsync("a.html", "c1");
    const second = await pages.showAsync("a.html", "c2");
    renameSync(join(pages.data, "pages"), join(pages.data, "moved"));
    symlinkSync(join(pages.data, "moved"), join(pages.data, "pages"), "junction");

    await pages.pages.removeChatAsync("c1");

    Assert.areEqual("false,true", [existsSync(pages.copyOf("c1", first)), existsSync(pages.copyOf("c2", second))].join());
  }

  @TestMethod
  public async leavesAloneAndLogsAFolderOutsideItsOwnAndStillRemovesTheOthers(): Promise<void> {
    using pages = new PagesHarness();
    for (const folder of [join("pages", "gone"), "outside"])
      mkdirSync(join(pages.data, folder), { recursive: true });
    writeFileSync(join(pages.data, "outside", "keep.txt"), "a");
    symlinkSync(join(pages.data, "outside"), join(pages.data, "pages", "linked"), "junction");
    pages.host.deleted = ["../outside", "linked", "gone"];

    await pages.pages.sweepAsync();

    Assert.isTrue(existsSync(join(pages.data, "outside", "keep.txt")));
    Assert.isFalse(existsSync(join(pages.data, "pages", "gone")));
    Assert.areEqual("../outside,linked", pages.host.deleted.join());
    Assert.areEqual(["../outside", "linked"].map(t => `The pages of chat ${t} could not be swept (OutsideDataFolderException).`).join("\n"), pages.lines.join("\n"));
  }

  @TestMethod
  public async sweepsNothingWhileNoPageWasEverWritten(): Promise<void> {
    using pages = new PagesHarness();

    await pages.pages.sweepAsync();

    Assert.areEqual(0, pages.lines.length);
  }
}
