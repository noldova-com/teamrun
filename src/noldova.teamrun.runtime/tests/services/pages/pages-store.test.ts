/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { DataDirectory, MethodFailureException, ModuleDatabase } from "@noldova/desktop.runtime";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, Skip, TestClass, TestMethod } from "@noldova/context.testing";
import { Pages } from "@noldova/teamrun.runtime";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";
import { RecordingOutput } from "../../fixtures/recording-output.fixture.js";

const makesPosixLinks = process.platform === "win32" ? Skip("A file link on Windows needs a right this account may lack.") : (): void => undefined;

@TestClass
export class PagesStoreTests {
  private static readonly MAXIMUM_BYTES: number = 5 * 1024 * 1024;
  private static readonly OUTSIDE_FOLDER: string = "Refused The file isn't in this chat's folder. Write the page in the chat's folder and show it from there.";
  private static readonly FILE_MISSING: string = "Refused The file doesn't exist or isn't a file.";
  private static readonly NOT_HTML: string = "Refused The file isn't an HTML page. Show a file whose name ends in .html or .htm.";
  private static readonly TOO_LARGE: string =
    "TooLarge The page is over 5 MB. Keep it smaller, for example by loading a large library from cdnjs, jsDelivr or unpkg.";
  private static readonly NOT_A_PAGE: string = "Refused That id is a canvas, not a page. Use the canvas tools, such as teamrun_canvas_read, for it.";
  private static readonly UNKNOWN: string = "Refused This chat has no page with that id. List the chat's pages to find it.";
  private static readonly STALE: string = "Stale The page has changed since that version. Read its current version and edit that.";
  private static readonly TITLE_TOO_LONG: string = "Refused The title is over 120 characters. Give a shorter one.";

  @TestMethod
  public async showsAFileFromTheChatsFolderAsAPageWithItsAuthorAndASavedCopy(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("options.html", "<h1>Options</h1>");

    const page = await pages.callAsync(PagesHarness.show, { path: "options.html", title: "Options" });

    const id = page.readNonBlankString("id");
    Assert.areEqual(1, page.readInteger("version"));
    Assert.areEqual("Opus Opus", `${page.readObject("madeBy").readString("name")} ${page.readObject("editedBy").readString("name")}`);
    Assert.areEqual(16, page.readInteger("bytes"));
    Assert.areEqual("<h1>Options</h1>", readFileSync(pages.copyOf("c1", id), "utf8"));
    Assert.areEqual(id, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").map(t => t.readString("id")).join());
  }

  @TestMethod
  public async showsAgainWithTheIdAndTheVersionReadAsTheNextVersionKeepingWhoMadeIt(): Promise<void> {
    using pages = new PagesHarness();
    const file = pages.file("a.html", "one");
    const first = await pages.callAsync(PagesHarness.show, { path: "a.html", title: "A" });
    const id = first.readNonBlankString("id");
    pages.file("a.html", "two");

    const second = await pages.callAsync(PagesHarness.show, { path: file, title: "A, again", page_id: id, base_version: 1 }, "Sol");

    Assert.areEqual(id, second.readNonBlankString("id"));
    Assert.areEqual("2 A, again", `${String(second.readInteger("version"))} ${second.readString("title")}`);
    Assert.areEqual("Opus Sol", `${second.readObject("madeBy").readString("name")} ${second.readObject("editedBy").readString("name")}`);
    Assert.areEqual(first.readString("createdAt"), second.readString("createdAt"));
    Assert.areEqual("two", (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html"));
    const earlier = await pages.callAsync(PagesHarness.read, { page_id: id, version: 1 });
    Assert.areEqual("one Opus", `${earlier.readString("html")} ${earlier.readObject("editedBy").readString("name")}`);
    Assert.areEqual(1, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
  }

  @TestMethod
  public async refusesShowingAgainFromAnOlderVersionOrWithoutOneSoAnotherTeammatesEditStays(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "mine");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "theirs" }, "Sol");

    const stale = await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 1 });
    const missing = await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id });

    Assert.areEqual(`${PagesStoreTests.STALE} Its current version is 2.`, stale);
    Assert.areEqual("Refused Give base_version, the version you last read, with page_id.", missing);
    Assert.areEqual("theirs 2", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async keepsTheSavedCopyOfTheVersionTheDatabaseHoldsWhenAShowOrAnEditFailsToCommit(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "one");
    const id = await pages.showAsync();
    pages.file("a.html", "two");
    pages.database.failsCommit = true;

    await Assert.throwsAsync(() => pages.callAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 1 }), Error);
    await Assert.throwsAsync(() => pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "three" }), Error);
    const copy = readFileSync(pages.copyOf("c1", id), "utf8");
    pages.database.failsCommit = false;

    Assert.areEqual("one one 1", `${copy} ${await PagesStoreTests.currentAsync(pages, id)}`);
  }

  @TestMethod
  public async keepsAShowsSavedVersionAndLogsWhyWhenItsCopyCantBeWrittenAfterTheCommit(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "one");
    const id = await pages.showAsync();
    pages.file("a.html", "two");
    rmSync(pages.copyOf("c1", id));
    mkdirSync(pages.copyOf("c1", id));

    const shown = await pages.callAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 1 });
    rmSync(pages.copyOf("c1", id), { recursive: true });

    Assert.areEqual(JSON.stringify([2, 1]), JSON.stringify([shown.readInteger("version"),
      pages.lines.filter(t => t.startsWith("A page's version was saved, but its copy for showing could not be written (")).length]));
  }

  @TestMethod
  public async takesOneOfTwoShowsAgainFromTheSameVersionAtOnceAndRefusesTheOtherStale(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();
    const input = { path: "a.html", title: "A", page_id: id, base_version: 1 };

    const outcomes = await Promise.all([pages.outcomeAsync(PagesHarness.show, input), pages.outcomeAsync(PagesHarness.show, input, "Sol")]);

    Assert.areEqual(`Taken|${PagesStoreTests.STALE} Its current version is 2.`, outcomes.join("|"));
    Assert.areEqual("a 2", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async takesOneOfTwoEditsFromTheSameVersionAtOnceAndRefusesTheOtherStale(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();

    const outcomes = await Promise.all([pages.outcomeAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b" }),
      pages.outcomeAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "c" }, "Sol")]);

    Assert.areEqual(`Taken|${PagesStoreTests.STALE} Its current version is 2.`, outcomes.join("|"));
    Assert.areEqual("b 2", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async refusesAFileOutsideTheChatsFolderOrReachedThroughALinkOutOfIt(): Promise<void> {
    using pages = new PagesHarness();
    const outside = pages.directory.resolve("outside");
    mkdirSync(outside);
    writeFileSync(join(outside, "x.html"), "x");
    symlinkSync(outside, join(pages.work, "linked"), "junction");

    for (const path of [join(outside, "x.html"), "../outside/x.html", "linked/x.html", join(outside, "gone.html"), "../outside/gone.html", "linked/gone.html"])
      Assert.areEqual(PagesStoreTests.OUTSIDE_FOLDER, await pages.failureAsync(PagesHarness.show, { path, title: "X" }));
    Assert.areEqual(0, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
  }

  @TestMethod
  public async refusesAMissingFileAFolderAndAFileThatIsntHtml(): Promise<void> {
    using pages = new PagesHarness();
    mkdirSync(join(pages.work, "folder.html"));
    pages.file("notes.txt", "text");
    pages.file("upper.HTM", "upper");

    Assert.areEqual(PagesStoreTests.FILE_MISSING, await pages.failureAsync(PagesHarness.show, { path: "missing.html", title: "M" }));
    Assert.areEqual(PagesStoreTests.FILE_MISSING, await pages.failureAsync(PagesHarness.show, { path: "folder.html", title: "F" }));
    Assert.areEqual(PagesStoreTests.NOT_HTML, await pages.failureAsync(PagesHarness.show, { path: "notes.txt", title: "N" }));
    Assert.areEqual(1, (await pages.callAsync(PagesHarness.show, { path: "upper.HTM", title: "U" })).readInteger("version"));
  }

  @TestMethod
  public async refusesAFileOver5MegabytesAndTakesOneOfExactly5(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("big.html", "a".repeat(PagesStoreTests.MAXIMUM_BYTES + 1));
    pages.file("limit.html", "a".repeat(PagesStoreTests.MAXIMUM_BYTES));

    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.show, { path: "big.html", title: "B" }));
    Assert.areEqual(PagesStoreTests.MAXIMUM_BYTES, (await pages.callAsync(PagesHarness.show, { path: "limit.html", title: "L" })).readInteger("bytes"));
  }

  @TestMethod
  public async refusesAFileUnder5MegabytesWhoseInvalidUtf8GrowsOver5OnceDecoded(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("bytes.html", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2, 0xff));

    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.show, { path: "bytes.html", title: "B" }));
    Assert.isFalse(existsSync(join(pages.data, "pages")));
  }

  @TestMethod
  public async refusesATitleOver120CharactersWhenShowingOrEditing(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = (await pages.callAsync(PagesHarness.show, { path: "a.html", title: "t".repeat(120) })).readNonBlankString("id");

    Assert.areEqual(PagesStoreTests.TITLE_TOO_LONG, await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "t".repeat(121) }));
    Assert.areEqual(PagesStoreTests.TITLE_TOO_LONG, await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b", title: "t".repeat(121) }));
    Assert.areEqual("a 1", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async countsATitleInCharactersSoSixtyOneEmojiAreTaken(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const title = "\u{1F600}".repeat(61);

    const page = await pages.callAsync(PagesHarness.show, { path: "a.html", title });

    Assert.areEqual(title, page.readNonBlankString("title"));
    Assert.areEqual(PagesStoreTests.TITLE_TOO_LONG, await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "\u{1F600}".repeat(121) }));
  }

  @TestMethod
  public async treatsAPageOfAnotherChatAsUnknown(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();

    Assert.areEqual(PagesStoreTests.UNKNOWN, await pages.failureAsync(PagesHarness.read, { page_id: id }, "Opus", "c2"));
    Assert.areEqual(PagesStoreTests.UNKNOWN, await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b" }, "Sol", "c2"));
    Assert.areEqual(PagesStoreTests.UNKNOWN, await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: "missing", base_version: 1 }));
    Assert.areEqual(0, (await pages.callAsync(PagesHarness.list, {}, "Opus", "c2")).readObjectArray("pages").length);
  }

  @TestMethod
  public async editsByReplacingTheHtmlOrByReplacementsAppliedInOrder(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>one</p><p>two</p>");
    const id = await pages.showAsync();

    const replaced = await pages.callAsync(PagesHarness.edit,
      { page_id: id, base_version: 1, edits: [{ find: "one", replace: "$& and $1" }, { find: "$& and $1</p><p>two", replace: "first</p><p>second" }], title: "A, edited" },
      "Sol");
    const rewritten = await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 2, html: "<p>new</p>" });

    Assert.areEqual("2 A, edited Sol", `${String(replaced.readInteger("version"))} ${replaced.readString("title")} ${replaced.readObject("editedBy").readString("name")}`);
    Assert.areEqual("<p>first</p><p>second</p>", (await pages.callAsync(PagesHarness.read, { page_id: id, version: 2 })).readString("html"));
    Assert.areEqual("3 A, edited Opus", `${String(rewritten.readInteger("version"))} ${rewritten.readString("title")} ${rewritten.readObject("editedBy").readString("name")}`);
    Assert.isTrue(rewritten.readString("path").endsWith("a.html"));
    Assert.areEqual("<p>new</p>", readFileSync(pages.copyOf("c1", id), "utf8"));
  }

  @TestMethod
  public async refusesAnEditFromAnOlderVersionNamingTheCurrentOne(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b" }, "Sol");

    Assert.areEqual(`${PagesStoreTests.STALE} Its current version is 2.`,
      await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "c" }));
    Assert.areEqual("b 2", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async refusesAnEditWithBothOrNeitherOrAFindThatIsntThereExactlyOnceNamingTheEdit(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "aa b");
    const id = await pages.showAsync();
    const edit = (input: JsonObject): Promise<string> => pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, ...input }, "Sol");

    Assert.areEqual("Refused Give either the page's new HTML or at least one edit, not both.", await edit({}));
    Assert.areEqual("Refused Give either the page's new HTML or at least one edit, not both.", await edit({ html: "x", edits: [{ find: "b", replace: "c" }] }));
    Assert.areEqual("Refused An edit's text to find isn't in the page. Read the page and copy the text exactly. It's edit 2.",
      await edit({ edits: [{ find: "b", replace: "c" }, { find: "z", replace: "y" }] }));
    Assert.areEqual("Refused An edit's text to find is in the page more than once. Include more of the text around it so it matches once. It's edit 1.",
      await edit({ edits: [{ find: "a", replace: "c" }] }));
    Assert.isTrue((await edit({ edits: [{ find: "", replace: "c" }] })).startsWith("OutcomeUncertain "));
    Assert.areEqual("aa b 1", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async refusesAnEditThatWouldPassTheLimit(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();

    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.edit,
      { page_id: id, base_version: 1, edits: [{ find: "a", replace: "é".repeat(PagesStoreTests.MAXIMUM_BYTES / 2 + 1) }] }, "Sol"));
    Assert.areEqual("a 1", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async keepsTheLast50VersionsAndRefusesAnOlderOne(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "v1");
    const id = await pages.showAsync();
    for (let version = 1; version <= 50; version++)
      await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: version, html: `v${String(version + 1)}` }, "Sol");

    Assert.areEqual("v2", (await pages.callAsync(PagesHarness.read, { page_id: id, version: 2 })).readString("html"));
    Assert.areEqual("v51", (await pages.callAsync(PagesHarness.read, { page_id: id, version: 51 })).readString("html"));
    Assert.areEqual("Refused The page has no such version. Only its last 50 versions are kept.",
      await pages.failureAsync(PagesHarness.read, { page_id: id, version: 1 }));
  }

  @TestMethod
  public async keepsPagesAcrossARestart(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "kept");
    const directory = new DataDirectory(pages.directory.resolve("database"));
    let id = "";
    {
      using database = await ModuleDatabase.openAsync(directory, "teamrun", Pages.migrations, new Date(), new RecordingOutput());
      pages.restart(database);
      id = await pages.showAsync();
    }

    using reopened = await ModuleDatabase.openAsync(directory, "teamrun", Pages.migrations, new Date(), new RecordingOutput());
    pages.restart(reopened);

    Assert.areEqual("kept 1", await PagesStoreTests.currentAsync(pages, id));
    Assert.areEqual("Opus", (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages")[0]?.readObject("madeBy").readString("name"));
  }

  @TestMethod
  public async removesAChatsPagesVersionsAndCopiesLeavingTheOtherChats(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const id = await pages.showAsync();
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "b" }, "Sol");
    const kept = await pages.showAsync("a.html", "c2");

    await pages.pages.removeChatAsync("c1");

    Assert.areEqual(0, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
    Assert.areEqual(0, pages.database.readAll("SELECT pageId FROM pageVersions WHERE chatId = 'c1'").length);
    Assert.isFalse(existsSync(pages.copyOf("c1", id)));
    Assert.areEqual("a 1", await PagesStoreTests.currentAsync(pages, kept, "c2"));
    Assert.isTrue(existsSync(pages.copyOf("c2", kept)));
  }

  @TestMethod
  public async listsOnlyTheChatsPagesLeavingOutArtboardsAndItsCanvasesApart(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "a");
    const first = await pages.showAsync();
    const second = await pages.showAsync();
    const other = await pages.showAsync("a.html", "c2");
    const canvas = (await pages.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await pages.callAsync("teamrun_canvas_add_artboard", { canvas_id: canvas, base_version: 1, path: "a.html", title: "A" });
    await pages.callAsync(PagesHarness.edit, { page_id: first, base_version: 1, html: "b" });

    const listed = await pages.callAsync(PagesHarness.list, {});
    const otherListed = await pages.callAsync(PagesHarness.list, {}, "Opus", "c2");

    Assert.areEqual(`${first},${second} ${canvas}`, `${listed.readObjectArray("pages").map(t => t.readString("id")).join()} `
      + listed.readObjectArray("canvases").map(t => t.readString("id")).join());
    Assert.areEqual(`${other} `, `${otherListed.readObjectArray("pages").map(t => t.readString("id")).join()} `
      + otherListed.readObjectArray("canvases").map(t => t.readString("id")).join());
  }

  @TestMethod
  public async findsAPageOfAnyChatByItsIdButNotACanvasOrAnUnknownId(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", "<p>a</p>");
    const other = await pages.showAsync("a.html", "c2");
    const canvas = (await pages.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    const serving = new PagesServing();
    await pages.pages.serveAsync(serving, new ManualTimer());
    try {
      const messageOf = async (pageId: string): Promise<string> =>
        (await Assert.throwsAsync(() => serving.callAsync("teamrun.pageRead", { pageId, version: 1 }), MethodFailureException)).failure.message;

      const read = await serving.callAsync("teamrun.pageRead", { pageId: other, version: 1 });

      Assert.areEqual("<p>a</p>", read);
      Assert.areEqual([PagesStoreTests.NOT_A_PAGE, PagesStoreTests.UNKNOWN].map(t => t.slice("Refused ".length)).join("|"),
        [await messageOf(canvas), await messageOf("p-unknown")].join("|"));
    }
    finally {
      await pages.pages.closeAsync();
    }
  }

  @TestMethod
  public async keepsTheImagesAPageNamesByAPathFromItsFileInTheShownPageAndLeavesOtherSourcesAlone(): Promise<void> {
    using pages = new PagesHarness();
    const before = Buffer.from([1, 2, 3]);
    const after = Buffer.from([4, 5, 6]);
    const percent = Buffer.from([7, 8]);
    const spaced = Buffer.from([9]);
    pages.file("before.png", before);
    mkdirSync(join(pages.work, "shots"));
    writeFileSync(join(pages.work, "shots", "after.JPG"), after);
    pages.file("100%.gif", percent);
    pages.file("my shot.svg", spaced);
    pages.file("report.html", "<img src=\"before.png\" alt=\"b\"><img alt='a' src='shots/after.JPG?v=2'><img src=100%.gif>"
      + "<img src=\"my%20shot.svg\"><div style=\"background: url('before.png')\"></div><style>.x { background: url( shots/after.JPG#top ) }</style>"
      + "<img src=\"https://example.com/x.png\"><img src=\"data:image/png;base64,AA==\"><img src=\"\"><style>.y { fill: url(#g); filter: url('#h') }</style>");
    const data = (type: string, content: Buffer): string => `data:${type};base64,${content.toString("base64")}`;

    const page = await pages.callAsync(PagesHarness.show, { path: "report.html", title: "Report" });

    const html = `<img src="${data("image/png", before)}" alt="b"><img alt='a' src="${data("image/jpeg", after)}"><img src="${data("image/gif", percent)}">`
      + `<img src="${data("image/svg+xml", spaced)}"><div style="background: url('${data("image/png", before)}')"></div>`
      + `<style>.x { background: url(${data("image/jpeg", after)}#top) }</style>`
      + "<img src=\"https://example.com/x.png\"><img src=\"data:image/png;base64,AA==\"><img src=\"\"><style>.y { fill: url(#g); filter: url('#h') }</style>";
    Assert.areEqual(html, readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
    Assert.areEqual(Buffer.byteLength(html), page.readInteger("bytes"));
  }

  @TestMethod
  public async readsAnImageFromTheChatsExtraFolderAndRefusesEveryImageOutsideItsFoldersMissingOrNotAnImageNamingEach(): Promise<void> {
    using pages = new PagesHarness();
    const extra = pages.directory.resolve("extra");
    const outside = pages.directory.resolve("outside");
    mkdirSync(extra);
    mkdirSync(outside);
    writeFileSync(join(extra, "shot.webp"), Buffer.from([1]));
    writeFileSync(join(outside, "x.png"), Buffer.from([2]));
    symlinkSync(outside, join(pages.work, "linked"), "junction");
    mkdirSync(join(pages.work, "folder.png"));
    pages.file("notes.txt", "text");
    pages.host.extras = [extra, pages.directory.resolve("gone")];
    pages.file("extra.html", "<img src=\"../extra/shot.webp\">");
    pages.file("bad.html", "<img src=\"../outside/x.png\"><img src=\"linked/x.png\"><img src=\"missing.png\"><img src=\"folder.png\">"
      + "<img src=\"notes.txt\"><img src=\"missing.png\"><img src=\"../extra/shot.webp\">");

    const page = await pages.callAsync(PagesHarness.show, { path: "extra.html", title: "Extra" });

    Assert.areEqual(`<img src="data:image/webp;base64,${Buffer.from([1]).toString("base64")}">`,
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
    Assert.areEqual("Refused The page names images TeamRun can't keep in it: ../outside/x.png isn't in the chat's folders; "
      + "linked/x.png isn't in the chat's folders; missing.png doesn't exist or isn't a file; folder.png doesn't exist or isn't a file; "
      + "notes.txt isn't a PNG, JPEG, GIF, WebP, SVG, AVIF, BMP or ICO image. "
      + "Keep each image in the chat's folders and name it by its path from the page, such as shots/before.png.",
    await pages.failureAsync(PagesHarness.show, { path: "bad.html", title: "Bad" }));
    Assert.areEqual(1, (await pages.callAsync(PagesHarness.list, {})).readObjectArray("pages").length);
  }

  @TestMethod
  public async refusesAPageOver5MegabytesOnceItsImagesAreKeptAndAnImageOver5OnItsOwn(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("big.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES + 1));
    pages.file("half.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2));
    pages.file("third.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 3));
    pages.file("big.html", "<img src=\"big.png\">");
    pages.file("halves.html", "<img src=\"half.png\"><img src=\"half.png\"><div style=\"background: url(third.png)\"></div>");
    pages.file("half.html", "<img src=\"half.png\">");

    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.show, { path: "big.html", title: "B" }));
    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.show, { path: "halves.html", title: "H" }));
    Assert.isTrue((await pages.callAsync(PagesHarness.show, { path: "half.html", title: "H" })).readInteger("bytes") > PagesStoreTests.MAXIMUM_BYTES / 2);
  }

  @TestMethod
  public async answersTheSameForAnImageOutsideTheFoldersWhetherItExistsOrNot(): Promise<void> {
    using pages = new PagesHarness();
    const outside = pages.directory.resolve("outside");
    const beside = pages.directory.resolve("workshop");
    for (const folder of [outside, beside]) {
      mkdirSync(folder);
      writeFileSync(join(folder, "x.png"), Buffer.from([2]));
    }
    symlinkSync(outside, join(pages.work, "linked"), "junction");
    symlinkSync(pages.directory.resolve("nowhere"), join(pages.work, "dangling"), "junction");
    const sources = ["../outside/x.png", "../outside/gone.png", "%2e%2e/outside/x.png", "../workshop/x.png", "../workshop/gone.png", "linked/x.png",
      "linked/gone.png", "dangling/x.png", "shots/../../outside/x.png"];

    for (const source of sources) {
      pages.file("page.html", `<img src="${source}">`);

      Assert.areEqual(PagesStoreTests.refusalOf(`${source} isn't in the chat's folders`), await PagesStoreTests.refusedPageAsync(pages));
    }
  }

  @TestMethod
  @makesPosixLinks
  public async refusesAnAbsolutePathAndAFileLinkOutsideTheFoldersAndFollowsALinkInsideThem(): Promise<void> {
    using pages = new PagesHarness();
    const outside = pages.directory.resolve("outside.png");
    writeFileSync(outside, Buffer.from([2]));
    const inside = Buffer.from([3]);
    pages.file("real.png", inside);
    symlinkSync(outside, join(pages.work, "away.png"));
    symlinkSync("real.png", join(pages.work, "near.png"));
    symlinkSync(pages.work, join(pages.work, "self"));
    const refused = ["away.png", outside, `${outside}.gone`, "/etc/hosts"];
    const followed = ["near.png", join(pages.work, "real.png"), "self/self/near.png"];

    for (const source of refused) {
      pages.file("page.html", `<img src="${source}">`);

      Assert.areEqual(PagesStoreTests.refusalOf(`${source} isn't in the chat's folders`), await PagesStoreTests.refusedPageAsync(pages));
    }
    pages.file("page.html", followed.map(t => `<img src="${t}">`).join(String.empty));
    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });
    Assert.areEqual(`<img src="data:image/png;base64,${inside.toString("base64")}">`.repeat(3),
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async refusesALinkThatLeadsToItselfOrToAFolderAndANameNoFileCanHaveAsMissing(): Promise<void> {
    using pages = new PagesHarness();
    symlinkSync(join(pages.work, "loop.png"), join(pages.work, "loop.png"), "junction");
    symlinkSync(pages.work, join(pages.work, "self"), "junction");

    for (const source of ["loop.png", "self", "a%00b.png"]) {
      pages.file("page.html", `<img src="${source}">`);

      Assert.areEqual(PagesStoreTests.refusalOf(`${source} doesn't exist or isn't a file`), await PagesStoreTests.refusedPageAsync(pages));
    }
  }

  @TestMethod
  public async keepsTheViewEachSourceNamesInAnSvgImage(): Promise<void> {
    using pages = new PagesHarness();
    const sprite = Buffer.from("<svg xmlns=\"http://www.w3.org/2000/svg\"><view id=\"a\"/><view id=\"b\"/></svg>");
    pages.file("sprite.svg", sprite);
    pages.file("page.html", "<img src=\"sprite.svg#a\"><img src=\"sprite.svg?v=1#svgView(viewBox(0,0,8,8))\">"
      + "<style>.b { background: url('sprite.svg#b') } .c { background: url(sprite.svg#c\\(\\<d) }</style><img src=\"sprite.svg#e&amp;f&quot;\">");

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "Views" });

    const data = `data:image/svg+xml;base64,${sprite.toString("base64")}`;
    Assert.areEqual(`<img src="${data}#a"><img src="${data}#svgView(viewBox(0,0,8,8))">`
      + `<style>.b { background: url('${data}#b') } .c { background: url(${data}#c\\(%3Cd) }</style><img src="${data}#e&amp;f%22">`,
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async readsThePageAsABrowserDoesAndLeavesEverythingElseAsItWasWritten(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.png", Buffer.from([1]));
    const data = `data:image/png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", PagesStoreTests.pageOf("src= ' a.png '"));

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(PagesStoreTests.pageOf(`src="${data}"`), readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async keepsOnlyThePicturesAStyleNamesAndLeavesItsCommentsFontsAndImports(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.png", Buffer.from([1]));
    const data = `data:image/png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", PagesStoreTests.stylesheetOf("url(a.png)", "\"a.png\""));

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(PagesStoreTests.stylesheetOf(`url(${data})`, `"${data}"`), readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async keepsThePicturesOfStylesInDrawingsAndOfAnElementTheParserRepeatsOrMerges(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a&b.png", Buffer.from([1]));
    const data = `data:image/png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", "<svg><style>g > a { fill: url(a&amp;b.png) } <g></g></style></svg>"
      + "<b style=\"background: url(&quot;a&amp;b.png&quot;)\"><p>1</b>2</p><body style=\"background: url(a.png)\">");

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(`<svg><style>g > a { fill: url(${data}) } <g></g></style></svg><b style="background: url(&quot;${data}&quot;)"><p>1</b>2</p>`
      + "<body style=\"background: url(a.png)\">", readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async stopsAtTheSizeLimitHoweverOftenAPageRepeatsAnImage(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("half.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2));
    pages.file("gallery.html", "<img src=\"half.png\">".repeat(100_000));

    Assert.areEqual(PagesStoreTests.TOO_LARGE, await pages.failureAsync(PagesHarness.show, { path: "gallery.html", title: "G" }));
  }

  private static async refusedPageAsync(pages: PagesHarness): Promise<string> {
    return pages.failureAsync(PagesHarness.show, { path: "page.html", title: "P" });
  }

  private static pageOf(image: string): string {
    return "<!doctype html>\r\n<!-- \u{1f600} <img src=\"gone.png\"> -->\r\n"
      + `<p title="<img src='gone.png'>">\u{1f600}<IMG alt="A > B"\r\n ${image} alt=again>`
      + "<script>const t = '<img src=\"gone.png\">';</script><textarea><img src=\"gone.png\"></textarea>"
      + `<template><img ${image}></template><img alt="none"><img data-src="gone.png" ${image}>`
      + "\r\n<svg><style>.s { color: red }</style></svg><b style=\"color: red\"><p>1</b>2</p></body>\r\n";
  }

  private static stylesheetOf(image: string, quoted: string): string {
    return "<style>@import url(gone.css);\r\n@import url('gone.css') print;\r\n@namespace url(gone);\r\n"
      + "/* background: url(gone.png) */ @font-face { font-family: F; src: url(gone.woff2), url( \"gone.woff\" ) }\r\n"
      + `@media print { .a { background: ${image} } } .b { background: URL( ${quoted} ) no-repeat; content: "url(gone.png)" }\r\n`
      + "@supports (background: url(gone.png)) { .c { color: red } } .d { content: format(\"gone.png\") }</style>";
  }

  private static refusalOf(reason: string): string {
    return `Refused The page names images TeamRun can't keep in it: ${reason}. `
      + "Keep each image in the chat's folders and name it by its path from the page, such as shots/before.png.";
  }

  private static async currentAsync(pages: PagesHarness, id: string, chatId: string = "c1"): Promise<string> {
    const read = await pages.callAsync(PagesHarness.read, { page_id: id }, "Opus", chatId);
    return `${read.readString("html")} ${String(read.readInteger("version"))}`;
  }
}
