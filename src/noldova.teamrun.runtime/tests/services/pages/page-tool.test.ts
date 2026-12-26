/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";

import { ToolFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { Pages } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../../fixtures/memory-module-database.fixture.js";
import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";

@TestClass
export class PageToolTests {
  @TestMethod
  public async showsTheFileFromTheCallersFolderAsTheCallersAuthorAndMarksSending(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const call = PagesHarness.callOf({ path: "a.html", title: "A" });

    const result = await pages.handlerOf(PagesHarness.show).handleAsync(call);

    const page = PagesHarness.answerOf(result);
    Assert.areEqual(1, page.readInteger("version"));
    Assert.areEqual(JSON.stringify({ teammateId: "t-opus", name: "Opus" }), JSON.stringify(page.readObject("madeBy").toJson()));
    Assert.areEqual("teamrun:teamrun_show_page", result.content[0]?.origin);
    Assert.isTrue(call.hasMarkedSending);
    Assert.isTrue(existsSync(pages.copyOf("c1", page.readNonBlankString("id"))));
  }

  @TestMethod
  public async listsTheChatsPagesWithoutMarkingSending(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync();
    const call = PagesHarness.callOf({});

    const result = await pages.handlerOf(PagesHarness.list).handleAsync(call);

    Assert.areEqual(id, PagesHarness.answerOf(result).readObjectArray("pages").map(t => t.readNonBlankString("id")).join());
    Assert.isFalse(call.hasMarkedSending);
  }

  @TestMethod
  public async readsAVersionWithWhoMadeItAndItsHtmlMarkedUntrusted(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>b</p>" }, "Sol");

    const current = await pages.callAsync(PagesHarness.read, { page_id: id });
    const first = await pages.callAsync(PagesHarness.read, { page_id: id, version: 1 });

    Assert.areEqual(JSON.stringify([2, "Sol", "<p>b</p>", "untrusted"]), JSON.stringify([current.readInteger("version"),
      current.readObject("editedBy").readString("name"), current.readString("html"), current.readString("htmlTrust")]));
    Assert.areEqual(JSON.stringify([1, "Opus", "<p>a</p>"]), JSON.stringify([first.readInteger("version"), first.readObject("editedBy").readString("name"),
      first.readString("html")]));
  }

  @TestMethod
  public async editsWithReplacementsAndATitleAndMarksSending(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync();
    const call = PagesHarness.callOf({ page_id: id, base_version: 1, edits: [{ find: "a", replace: "c" }], title: "B" });

    const page = PagesHarness.answerOf(await pages.handlerOf(PagesHarness.edit).handleAsync(call));

    Assert.areEqual("2 B", `${String(page.readInteger("version"))} ${page.readNonBlankString("title")}`);
    Assert.isTrue(call.hasMarkedSending);
  }

  @TestMethod
  public async marksSendingOnlyOnceEveryCheckPassesSoARefusalKeepsItsCode(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync();
    const shown = PagesHarness.callOf({ path: "../a.html", title: "A" });
    const edited = PagesHarness.callOf({ page_id: id, base_version: 2, html: "<p>b</p>" });

    const refused = await Assert.throwsAsync(() => pages.handlerOf(PagesHarness.show).handleAsync(shown), ToolFailureException);
    const stale = await Assert.throwsAsync(() => pages.handlerOf(PagesHarness.edit).handleAsync(edited), ToolFailureException);

    Assert.areEqual("Refused Stale", `${refused.failure.code} ${stale.failure.code}`);
    Assert.isFalse(shown.hasMarkedSending);
    Assert.isFalse(edited.hasMarkedSending);
  }

  @TestMethod
  public async passesOnAnUnexpectedFailureAsItsOutcomeUncertain(): Promise<void> {
    using pages = new PagesHarness();

    pages.host.failure = new Error("The disk is full.");
    const error = await pages.failureAsync(PagesHarness.list, {});
    pages.host.failure = "down";
    const thrown = await pages.failureAsync(PagesHarness.list, {});

    Assert.areEqual("OutcomeUncertain The disk is full.", error);
    Assert.areEqual("OutcomeUncertain down", thrown);
  }

  @TestMethod
  public async removesAChatsPagesAndSweepsOnlyTheDeletedChatsTheHostNames(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const first = await pages.showAsync();
    await pages.showAsync("a.html", "c2");
    await pages.showAsync("a.html", "c3");
    await pages.pages.removeChatAsync("c1");
    pages.host.deleted = ["c2"];

    await pages.pages.sweepAsync();

    Assert.isFalse(existsSync(pages.copyOf("c1", first)));
    Assert.areEqual(1, pages.database.readAll("SELECT id FROM pages").length);
    Assert.areEqual(0, pages.lines.length);
  }

  @TestMethod
  public async logsEachChatItCannotSweepAndSweepsTheRestSoTheAppStillStarts(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    await pages.showAsync("a.html", "c1");
    await pages.showAsync("a.html", "c2");
    pages.host.deleted = ["c1", "c2"];
    pages.database.run("DROP TABLE pageVersions");

    await pages.pages.sweepAsync();
    pages.host.chatFailure = "down";
    await pages.pages.sweepAsync();

    Assert.areEqual(3, pages.lines.length);
    Assert.isTrue(pages.lines.slice(0, 2).every(t => /^The pages of chat c[12] could not be swept \(\w+\)\.$/.test(t)));
    Assert.areEqual("The chats with pages could not be listed to sweep (string).", pages.lines[2]);
    Assert.areEqual("c1,c2", pages.host.deleted.join());
  }

  @TestMethod
  public async logsAListingOfTheChatsThatFailsAndEndsTheSweepSoTheAppStillStarts(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const id = await pages.showAsync("a.html", "c1");
    pages.host.chatFailure = new TypeError("closed");

    await pages.pages.sweepAsync();

    Assert.areEqual("The chats with pages could not be listed to sweep (TypeError).", pages.lines.join("|"));
    Assert.isTrue(existsSync(pages.copyOf("c1", id)));
  }

  @TestMethod
  public describesTheToolsWithTheirRisksTitlesAndNextTool(): void {
    const pageTools = Pages.tools.slice(0, 4);

    Assert.areEqual("teamrun_show_page,teamrun_list_pages,teamrun_read_page,teamrun_edit_page", pageTools.map(t => t.name).join());
    Assert.areEqual("false,true,true,false", pageTools.map(t => t.hints?.isReadOnly).join());
    Assert.areEqual("true,false,false,true", pageTools.map(t => t.marksSending).join());
    Assert.isTrue(pageTools.every(t => t.nextTool === "teamrun_list_pages"));
    Assert.areEqual(JSON.stringify(["page_id", "base_version"]), JSON.stringify(pageTools[3]?.inputSchema["required"]));
    Assert.isTrue(JSON.stringify(pageTools[0]?.inputSchema["properties"]).includes("\"base_version\":{\"type\":\"integer\""));
    Assert.areEqual("120,120", [pageTools[0], pageTools[3]].map(t => JSON.stringify(t?.inputSchema["properties"]).match(/"title":\{[^}]*"maxLength":(\d+)/)?.[1]).join());
    Assert.isTrue(pageTools[0]?.description.includes("light and dark") === true);
  }

  @TestMethod
  public asksATeammateToShowAPageWithTheToolRatherThanServeItOrOpenItInABrowser(): void {
    const description = Pages.tools[0]?.description ?? "";

    Assert.isTrue(description.includes("Use it whenever the person asks you to show something as a page or a visual, or to make a page, a report, "
      + "a dashboard, a chart or a mock-up: write the HTML file and show it with this tool. Never serve the file on a local port or open it in a browser "
      + "for this: TeamRun's browser opens a local address only for a site the person allowed, so the person would usually see an empty tab. "));
    Assert.isTrue(description.includes("A picture it names by a path from the file must be in the chat's folders: in an img's src or srcset, "
      + "a source's srcset in a picture element, a video's poster, an SVG's image, or a CSS url() or image-set(). Showing keeps each in the page, "
      + "counted in the page's size every time the page names it, and is refused, naming the path, if one is missing or outside the folders. "
      + "It is refused too, naming the path, for any other file the page loads by a path, such as a script, a style sheet, a font, a video or a framed page. "));
  }

  @TestMethod
  public asksForAColorSchemeAndABackgroundOfThePagesOwnSoAPageForDarkModeNeverStandsOnWhite(): void {
    const artboard = Pages.tools.find(t => t.name === "teamrun_canvas_add_artboard")?.description ?? "";

    Assert.isTrue((Pages.tools[0]?.description ?? "").includes("Set color-scheme and the page's own background, since a page without them stands on white, also in dark mode. "));
    Assert.isTrue(artboard.includes("light and dark mode with color-scheme and a background of its own"));
  }

  @TestMethod
  public buildsItsTablesWithoutAnyOfTeamRuns(): void {
    using database = new MemoryModuleDatabase(Pages.migrations);

    const tables = database.readAll("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").map(t => String(t["name"]));

    Assert.areEqual("pageVersions,pages", tables.join());
    Assert.areEqual("20261111000000-pages,20261213130000-pageteammates,20261226200000-packedpages", Pages.migrations.map(t => t.id).join());
  }
}
