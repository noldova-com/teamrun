/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mock } from "node:test";
import { pathToFileURL } from "node:url";

import { Parser } from "parse5";

import { DataDirectory, MethodFailureException, ModuleDatabase } from "@noldova/desktop.runtime";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Assert, Skip, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Pages } from "@noldova/teamrun.runtime";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";
import { RecordingOutput } from "../../fixtures/recording-output.fixture.js";

const makesPosixLinks = process.platform === "win32" ? Skip("A file link on Windows needs a right this account may lack.") : (): void => undefined;

@TestClass
export class PagesStoreTests {
  private static readonly FILE_REFUSAL: string = "The page names files a page can't keep, since it keeps only pictures: a.txt. "
    + "Put scripts and styles in the page itself or load them from cdnjs.cloudflare.com, cdn.jsdelivr.net, unpkg.com, and leave the other files out.";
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
  public async keepsPlainTextAsWrittenWithoutParsingAndStillParsesMarkup(): Promise<void> {
    using pages = new PagesHarness();
    const text = "Notes &lt;img src='missing.png'&gt;";
    pages.file("text.html", text);
    pages.file("markup.html", "Notes <p>More</p>");
    const parse = mock.method(Parser, "parse");
    try {
      const id = await pages.showAsync("text.html");
      Assert.areEqual(text, readFileSync(pages.copyOf("c1", id), "utf8"));
      Assert.areEqual(0, parse.mock.callCount());
      await pages.showAsync("markup.html");
      Assert.areEqual(1, parse.mock.callCount());
    }
    finally {
      parse.mock.restore();
    }
  }

  @TestMethod
  public async parsesOnceWhenCheckingKeptPicturesAndEmbeddingNewOnes(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    pages.file("a.png", content);
    pages.file("a.html", "<img src='a.png'>");
    const id = await pages.showAsync();
    const mark = /kept-image:[^"]+/u.exec(await PagesStoreTests.currentAsync(pages, id))?.[0] ?? String.empty;
    const data = PagesStoreTests.dataOf("a.png", content);
    const own = "data:abcdefghijklmnopqrstuv";
    const svg = `<svg><style>g{fill:url(${mark}),url(a.png)}</style></svg>`;
    const page = `\uFEFF<p style='background:url(${mark}),url(${own}),url(a.png)'>A</p>\r\n${svg}<img src='a.png'>`;
    pages.file("a.html", page);
    const parse = mock.method(Parser, "parse");
    try {
      await pages.callAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 1 });
      const stored = `<svg><style>g{fill:url(${data}),url(${data})}</style></svg>`;
      const expected = `\uFEFF<p style="background:url(${data}),url(${own}),url(${data})">A</p>\r\n${stored}<img src="${data}">`;
      Assert.areEqual(expected, readFileSync(pages.copyOf("c1", id), "utf8"));
      Assert.areEqual(1, parse.mock.callCount());
      pages.file("a.html", `<img src="missing.png"><img srcset="${mark} 1x, ${mark.replace(":", "&colon;")} 2x">`);
      const refusal = await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 2 });
      Assert.isTrue(refusal.startsWith(`Refused The page's current version keeps no picture ${mark}.`));
      Assert.areEqual(2, parse.mock.callCount());
    }
    finally {
      parse.mock.restore();
    }
  }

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
    const data = (type: string, name: string, content: Buffer): string => `data:${type};name=${name};base64,${content.toString("base64")}`;

    const page = await pages.callAsync(PagesHarness.show, { path: "report.html", title: "Report" });

    const html = `<img src="${data("image/png", "before.png", before)}" alt="b"><img alt='a' src="${data("image/jpeg", "after.JPG", after)}">`
      + `<img src="${data("image/gif", "100%25.gif", percent)}">`
      + `<img src="${data("image/svg+xml", "my%20shot.svg", spaced)}"><div style="background: url('${data("image/png", "before.png", before)}')"></div>`
      + `<style>.x { background: url(${data("image/jpeg", "after.JPG", after)}#top) }</style>`
      + "<img src=\"https://example.com/x.png\"><img src=\"data:image/png;base64,AA==\"><img src=\"\"><style>.y { fill: url(#g); filter: url('#h') }</style>";
    Assert.areEqual(html, readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
    Assert.areEqual(Buffer.byteLength(html), page.readInteger("bytes"));
  }

  @TestMethod
  public async keepsEveryPictureASrcsetNamesWithItsWidthOrDensityAndReadsAndEditsThemAsItDoesASrc(): Promise<void> {
    using pages = new PagesHarness();
    const [light, dark, large] = [Buffer.from([1]), Buffer.from([2]), Buffer.from([3])];
    pages.file("light.png", light);
    pages.file("dark.png", dark);
    pages.file("large.png", large);
    pages.file("page.html", "<picture><source srcset=\"dark.png\" media=\"(prefers-color-scheme: dark)\"><source srcset='light.png 1x,large.png 2x'><img src=light.png></picture>"
      + "<img srcset=\"light.png 100w, https://example.com/x.png 200w, large.png\" sizes=\"50vw\"><img srcset=\"\">");
    const [first, second, third] = [PagesStoreTests.dataOf("light.png", light), PagesStoreTests.dataOf("dark.png", dark), PagesStoreTests.dataOf("large.png", large)];

    const id = (await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" })).readNonBlankString("id");
    const shown = readFileSync(pages.copyOf("c1", id), "utf8");
    const read = (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html");
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "sizes=\"50vw\"", replace: "sizes=\"90vw\"" }] }, "Sol");
    const edited = readFileSync(pages.copyOf("c1", id), "utf8");
    pages.file("page.html", read);
    await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P", page_id: id, base_version: 2 });

    Assert.areEqual(`<picture><source srcset="${second}" media="(prefers-color-scheme: dark)"><source srcset="${first} 1x,${third} 2x"><img src="${first}"></picture>`
      + `<img srcset="${first} 100w, https://example.com/x.png 200w, ${third}" sizes="50vw"><img srcset="">`, shown);
    Assert.isFalse(read.includes("base64"));
    Assert.areEqual(6, read.match(/kept-image:[0-9a-f]{16}\/(?:light|dark|large)\.png\/1-bytes/gu)?.length);
    Assert.areEqual(shown.replace("50vw", "90vw"), edited);
    Assert.areEqual(shown, readFileSync(pages.copyOf("c1", id), "utf8"));
  }

  @TestMethod
  @TestData("<img src=\"a.png\" srcset=\"a.png 1x, gone.png 2x\">")
  @TestData("<picture><source srcset=\"gone.png\"><img src=\"a.png\"></picture>")
  @TestData("<link rel=\"preload\" as=\"image\" imagesrcset=\"gone.png\">")
  @TestData("<link rel=\"icon\" href=\"gone.png\">")
  @TestData("<video poster=\"gone.png\"></video>")
  @TestData("<input type=\"image\" src=\"gone.png\">")
  @TestData("<svg><image href=\"gone.png\"/></svg>")
  @TestData("<table background=\"gone.png\"></table>")
  @TestData("<style>.a { background: image-set(\"a.png\" 1x, \"gone.png\" 2x) }</style>")
  @TestData("<iframe srcdoc=\"<img src='gone.png'>\"></iframe>")
  public async refusesAPageNamingEachPictureThatIsMissingOrOutsideTheFoldersWhereverThePageNamesIt(html: string): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.png", Buffer.from([1]));
    writeFileSync(pages.directory.resolve("outside.png"), Buffer.from([2]));
    pages.file("page.html", html);

    const missing = await PagesStoreTests.refusedPageAsync(pages);
    pages.file("page.html", html.replace("gone.png", "../outside.png"));
    const outside = await PagesStoreTests.refusedPageAsync(pages);

    Assert.areEqual(PagesStoreTests.refusalOf("gone.png doesn't exist or isn't a file"), missing);
    Assert.areEqual(PagesStoreTests.refusalOf("../outside.png isn't in the chat's folders"), outside);
  }

  @TestMethod
  public async keepsThePicturesAPageNamesInItsOtherPlacesAndLeavesItsLinksAsWritten(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    pages.file("a.svg", content);
    const pageOf = (picture: string): string => `<head><link rel="Icon" href="${picture}"><link rel="preload" as="image" href="${picture}" imagesrcset="${picture} 2x">`
      + "<link rel=\"next\" href=\"two.html\"><link rel=\"stylesheet\" href=\"https://cdn.jsdelivr.net/a.css\"></head>"
      + `<body background="${picture}"><video poster="${picture}" src="https://example.com/a.mp4"></video><input type="image" src="${picture}">`
      + `<svg><image href="${picture}"/><image xlink:href="${picture}"/><filter id="f"><feImage href="${picture}"/></filter>`
      + `<use href="#f"/><a href="two.html"><path fill="url(${picture}#g)" filter="url(#f)"/></a></svg>`
      + `<style>.a { background: image-set("${picture}" type("image/svg+xml") 1x, url("${picture}") calc((1 + 1) * 1x)); content: "a.svg" }</style>`
      + `<iframe srcdoc="<img src=&quot;${picture}&quot;><p>A &amp;amp; B</p>"></iframe><a href="two.html">Two</a><script src="https://unpkg.com/a.js"></script>`;
    pages.file("page.html", pageOf("a.svg"));

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(pageOf(`data:image/svg+xml;name=a.svg;base64,${content.toString("base64")}`), readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  @TestData("<script src=\"a.txt\"></script>")
  @TestData("<link rel=\"stylesheet\" href=\"a.txt\">")
  @TestData("<video src=\"a.txt\"></video>")
  @TestData("<audio><source src=\"a.txt\"></audio>")
  @TestData("<iframe src=\"a.txt\"></iframe>")
  @TestData("<object data=\"a.txt\"></object>")
  @TestData("<svg><use href=\"a.txt\"/></svg>")
  @TestData("<style>@import \"a.txt\" print;</style>")
  @TestData("<style>@import url(\"a.txt\");</style>")
  @TestData("<style>@import url(a.txt);</style>")
  @TestData("<style>@font-face { font-family: F; src: local(\"F\"), url(a.txt) format(\"woff2\") }</style>")
  public async refusesAPageThatLoadsAnyOtherFileByAPathAndNamesIt(html: string): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.txt", "text");
    pages.file("page.html", html);

    Assert.areEqual(`Refused ${PagesStoreTests.FILE_REFUSAL}`, await PagesStoreTests.refusedPageAsync(pages));
  }

  @TestMethod
  public async namesThePicturesAndTheOtherFilesItCantKeepInOneRefusal(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("page.html", "<img srcset=\"gone.png 2x\"><script src=\"a.txt\"></script><script src=\"a.txt\"></script>");

    Assert.areEqual(`${PagesStoreTests.refusalOf("gone.png doesn't exist or isn't a file")} ${PagesStoreTests.FILE_REFUSAL}`, await PagesStoreTests.refusedPageAsync(pages));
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

    Assert.areEqual(`<img src="data:image/webp;name=shot.webp;base64,${Buffer.from([1]).toString("base64")}">`,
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

    Assert.areEqual(PagesStoreTests.picturesTooLargeOf("big.png (5.0 MB)"), await pages.failureAsync(PagesHarness.show, { path: "big.html", title: "B" }));
    Assert.areEqual(PagesStoreTests.picturesTooLargeOf("half.png (2.5 MB)"), await pages.failureAsync(PagesHarness.show, { path: "halves.html", title: "H" }));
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
    Assert.areEqual(["near.png", "real.png", "near.png"].map(t => `<img src="${PagesStoreTests.dataOf(t, inside)}">`).join(String.empty),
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

    const data = `data:image/svg+xml;name=sprite.svg;base64,${sprite.toString("base64")}`;
    Assert.areEqual(`<img src="${data}#a"><img src="${data}#svgView(viewBox(0,0,8,8))">`
      + `<style>.b { background: url('${data}#b') } .c { background: url(${data}#c\\(%3Cd) }</style><img src="${data}#e&amp;f%22">`,
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async readsThePageAsABrowserDoesAndLeavesEverythingElseAsItWasWritten(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.png", Buffer.from([1]));
    const data = `data:image/png;name=a.png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", PagesStoreTests.pageOf("src= ' a.png '"));

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(PagesStoreTests.pageOf(`src="${data}"`), readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async keepsOnlyThePicturesAStyleNamesAndLeavesItsCommentsFontsAndImports(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.png", Buffer.from([1]));
    const data = `data:image/png;name=a.png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", PagesStoreTests.stylesheetOf("url(a.png)", "\"a.png\""));

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(PagesStoreTests.stylesheetOf(`url(${data})`, `"${data}"`), readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async keepsThePicturesOfStylesInDrawingsAndOfAnElementTheParserRepeats(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a&b.png", Buffer.from([1]));
    const data = `data:image/png;name=a%26b.png;base64,${Buffer.from([1]).toString("base64")}`;
    pages.file("page.html", "<svg><style>g > a { fill: url(a&amp;b.png) } <g></g></style></svg>"
      + "<b style=\"background: url(&quot;a&amp;b.png&quot;)\"><p>1</b>2</p>");

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.areEqual(`<svg><style>g > a { fill: url(${data}) } <g></g></style></svg><b style="background: url(&quot;${data}&quot;)"><p>1</b>2</p>`,
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
  }

  @TestMethod
  public async countsThePictureOfATagTheParserOpensAgainInTheNextParagraphOnce(): Promise<void> {
    using pages = new PagesHarness();
    const image = Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2);
    pages.file("half.png", image);
    pages.file("page.html", "<p><b style=\"background: url(half.png)\">1<p>2</b></p>");

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    Assert.isTrue(readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8")
      === `<p><b style="background: url(${PagesStoreTests.dataOf("half.png", image)})">1<p>2</b></p>`);
  }

  @TestMethod
  public async stopsAtTheSizeLimitWhenAPageRepeatsAnImageThatFitsOnceBeforeItLooksForTheNext(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("half.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2));
    pages.file("once.html", "<img src=\"half.png\"><img src=\"gone.png\">");
    pages.file("gallery.html", "<img src=\"half.png\"><img src=\"half.png\"><img src=\"gone.png\">");

    Assert.areEqual(PagesStoreTests.refusalOf("gone.png doesn't exist or isn't a file"),
      await pages.failureAsync(PagesHarness.show, { path: "once.html", title: "O" }));
    Assert.areEqual(PagesStoreTests.picturesTooLargeOf("half.png (2.5 MB)"), await pages.failureAsync(PagesHarness.show, { path: "gallery.html", title: "G" }));
  }

  @TestMethod
  public async takesAPageOfExactly5MegabytesWithItsImageAndRefusesOneByteMoreNamingItsLargestPictures(): Promise<void> {
    using pages = new PagesHarness();
    const image = Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2);
    const sizes = [1, 2, 3, 4, 5];
    pages.file("half.png", image);
    for (const size of sizes)
      pages.file(`${String(size)}.png`, Buffer.alloc(size * 1024));
    const stored = [Buffer.byteLength(`<img src="${PagesStoreTests.dataOf("half.png", image)}">`),
      ...sizes.map(t => Buffer.byteLength(`<img src="${PagesStoreTests.dataOf(`${String(t)}.png`, Buffer.alloc(t * 1024))}">`))].reduce((t, u) => t + u, 0);
    const html = `${sizes.map(t => `<img src="${String(t)}.png">`).join(String.empty)}<img src="half.png">`;
    const rest = "a".repeat(PagesStoreTests.MAXIMUM_BYTES - stored);
    pages.file("full.html", `${html}${rest}`);
    pages.file("over.html", `${html}${rest}a`);

    const page = await pages.callAsync(PagesHarness.show, { path: "full.html", title: "F" });

    Assert.areEqual(PagesStoreTests.MAXIMUM_BYTES, page.readInteger("bytes"));
    Assert.areEqual(PagesStoreTests.picturesTooLargeOf("half.png (2.5 MB), 5.png (5 KB), 4.png (4 KB), 3.png (3 KB), 2.png (2 KB)"),
      await pages.failureAsync(PagesHarness.show, { path: "over.html", title: "O" }));
  }

  @TestMethod
  public async keepsAnImageNamedByItsFullPathOrAFileAddressAndRefusesOneOutsideTheFoldersOnEverySystem(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    const inside = pages.file("my shot.png", content);
    const outside = pages.directory.resolve("outside.png");
    writeFileSync(outside, content);
    pages.file("page.html", `<img src="${inside}"><img src="${pathToFileURL(inside).href}?v=1#top">`);

    const page = await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" });

    const data = PagesStoreTests.dataOf("my%20shot.png", content);
    Assert.areEqual(`<img src="${data}"><img src="${data}#top">`, readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
    for (const source of [outside, pathToFileURL(outside).href, "file://server/share/x.png", "file:///x.png", "FILE:x.png"]) {
      pages.file("page.html", `<img src="${source}">`);

      Assert.areEqual(PagesStoreTests.refusalOf(`${source} isn't in the chat's folders`), await PagesStoreTests.refusedPageAsync(pages));
    }
    pages.file("page.html", "<img src=\"Q:\\gone\\x.png\">");
    Assert.isTrue((await PagesStoreTests.refusedPageAsync(pages)).startsWith("Refused The page names images TeamRun can't keep in it: Q:\\gone\\x.png "));
  }

  @TestMethod
  public async keepsThePictureOfABodyStyleAfterAByteOrderMarkAndRefusesOneOfATagThatComesAfterTheContentStarts(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    pages.file("a.png", content);
    pages.file("marked.html", "\uFEFF<html><body style=\"background: url(a.png)\"><img src=\"a.png\">");
    pages.file("page.html", "<p>1</p><html style=\"background: url(b.png)\"><body style=\"background: url( 'a.png' ), url(https://example.com/x.png)\">");
    pages.file("plain.html", "<p>1</p><body style=\"color: red\" class=\"a\">");

    const page = await pages.callAsync(PagesHarness.show, { path: "marked.html", title: "M" });
    const plain = await pages.callAsync(PagesHarness.show, { path: "plain.html", title: "P" });

    const data = PagesStoreTests.dataOf("a.png", content);
    Assert.areEqual(`\uFEFF<html><body style="background: url(${data})"><img src="${data}">`,
      readFileSync(pages.copyOf("c1", page.readNonBlankString("id")), "utf8"));
    Assert.areEqual("<p>1</p><body style=\"color: red\" class=\"a\">", readFileSync(pages.copyOf("c1", plain.readNonBlankString("id")), "utf8"));
    const late = "is named by an html or body tag that comes after the page's content starts, so put that tag first";
    Assert.areEqual(PagesStoreTests.refusalOf(`b.png ${late}; a.png ${late}`), await PagesStoreTests.refusedPageAsync(pages));
  }

  @TestMethod
  public async readsAPictureAsAShortTextAndKeepsItWhereAnEditOrANewHtmlOrTheShownFileLeavesThatText(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.alloc(3000, 1);
    const own = "<img src=\"data:image/png;base64,AA==\">";
    pages.file("it's (1).svg", content);
    pages.file("page.html", `<p>one</p><img src="it's (1).svg#v"><style>.a { background: url("it's (1).svg") }</style>${own}`);
    const id = (await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" })).readNonBlankString("id");
    const data = `data:image/svg+xml;name=it%27s%20%281%29.svg;base64,${content.toString("base64")}`;

    const read = (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html");
    const mark = /kept-image:[^"#]+/u.exec(read)?.[0] ?? String.empty;
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [
      { find: `<p>one</p><img src="${mark}#v">`, replace: `<img src="${mark}#w">` }
    ] }, "Sol");
    const edited = readFileSync(pages.copyOf("c1", id), "utf8");
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 2, html: `<b>${mark}</b><img src="${mark}">` }, "Sol");
    const rewritten = readFileSync(pages.copyOf("c1", id), "utf8");
    pages.file("page.html", `<img src="${mark}"><img src="it's (1).svg">`);
    await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P", page_id: id, base_version: 3 });

    Assert.isTrue(/^kept-image:[0-9a-f]{16}\/it%27s%20%281%29\.svg\/3000-bytes$/u.test(mark));
    Assert.areEqual(`<p>one</p><img src="${mark}#v"><style>.a { background: url("${mark}") }</style>${own}`, read);
    Assert.areEqual(`<img src="${data}#w"><style>.a { background: url("${data}") }</style>${own}`, edited);
    Assert.areEqual(`<b>${data}</b><img src="${data}">`, rewritten);
    Assert.areEqual(`<img src="${data}"><img src="${data}">`, readFileSync(pages.copyOf("c1", id), "utf8"));
  }

  @TestMethod
  @TestData("<div style='background: url(\"a.png\")'>2</div>", "<div style=\"background: url(&quot;*&quot;)\">2</div>")
  @TestData("<div style=\"background: url('a.png')\">2</div>", "<div style=\"background: url('*')\">2</div>")
  @TestData("<div style=\"background: url(a.png)\">2</div>", "<div style=\"background: url(*)\">2</div>")
  @TestData("<style>.a { background: url(\"a.png\") }</style>", "<style>.a { background: url(\"*\") }</style>")
  @TestData("<style>.a { background: url('a.png') }</style>", "<style>.a { background: url('*') }</style>")
  @TestData("<style>.a { background: url(a.png) }</style>", "<style>.a { background: url(*) }</style>")
  public async keepsAStylesPictureHoweverItsAddressIsQuotedWhenAnotherPartOfThePageIsEdited(shown: string, stored: string): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    const picture = stored.replace("*", PagesStoreTests.dataOf("a.png", content));
    pages.file("a.png", content);
    pages.file("page.html", `<p>one</p>${shown}`);
    const id = (await pages.callAsync(PagesHarness.show, { path: "page.html", title: "P" })).readNonBlankString("id");

    const read = (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html");
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "one", replace: "two" }] }, "Sol");
    const edited = readFileSync(pages.copyOf("c1", id), "utf8");
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 2, html: read }, "Sol");

    const mark = /kept-image:.*?-bytes/u.exec(read)?.[0] ?? String.empty;
    Assert.areEqual(`<p>one</p>${stored.replace("*", mark)}`, read);
    Assert.areEqual(`<p>two</p>${picture}`, edited);
    Assert.areEqual(`<p>one</p>${picture}`, readFileSync(pages.copyOf("c1", id), "utf8"));
  }

  @TestMethod
  public async endsAPictureTextAtItsSizeWhateverFollowsItAndRefusesAnIncompleteOne(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    pages.file("a.png", content);
    pages.file("a.html", "<img src=\"a.png\">");
    const id = await pages.showAsync();
    const mark = /kept-image:[^"]+/u.exec((await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html"))?.[0] ?? String.empty;
    const data = PagesStoreTests.dataOf("a.png", content);
    const unknown = "kept-image:0123456789abcdef/a.png/3-bytes";
    const incomplete = mark.slice(0, -"-bytes".length);

    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: `<b>${mark}. ${mark}&amp;${mark}|${mark}/a</b>` }, "Sol");

    Assert.areEqual(`<b>${data}. ${data}&amp;${data}|${data}/a</b>`, readFileSync(pages.copyOf("c1", id), "utf8"));
    for (const refused of [unknown, incomplete, "kept-image:", "kept-image:\u2026"])
      for (const html of [
        `<img src="${refused}">`, `<img src = '${refused}'>`, `<img src=${refused}>`, `<b style="background: url(&quot;${refused}&quot;)">1</b>`,
        `<style>.a { background: url( "${refused}" ) }</style>`, `<style>.a { background: url(${refused}) }</style>`
      ])
        Assert.areEqual(`Refused The page's current version keeps no picture ${refused}. Copy the text exactly as teamrun_read_page gives it, `
          + "or show the page from a file that names the picture by its path.",
          await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 2, html }, "Sol"), html);
    Assert.areEqual(`<b>${mark}. ${mark}&amp;${mark}|${mark}/a</b> 2`, await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  @TestData("<style>:root { --kept-image: none }</style>")
  @TestData("<style>:root{--kept-image:none;--my-kept-image:url(#a)}</style>")
  @TestData("<b style=\"--kept-image:none\">1</b>")
  @TestData("<style>.kept-image:hover { color: red }</style>")
  @TestData("<p>A read gives kept-image: and the picture's name.</p>")
  @TestData("<code>&lt;img src=\"kept-image:\"&gt;</code><!-- <img src=\"kept-image:\"> --><a href=\"#kept-image:\">1</a>")
  @TestData("<img alt=\"kept-image: 1x\" srcset=\"https://example.com/a.png?kept-image: 1x, https://example.com/b.png (kept-image:, 2x) 2x\">")
  public async keepsAPagesOwnNamesThatOnlyLookLikeAPictureText(html: string): Promise<void> {
    using pages = new PagesHarness();
    pages.file("a.html", html);

    const id = await pages.showAsync();
    const shown = await PagesStoreTests.currentAsync(pages, id);
    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: `${html}<p>2</p>` }, "Sol");

    Assert.areEqual(`${html} 1`, shown);
    Assert.areEqual(`${html}<p>2</p> 2`, await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  @TestData("<img src=\"&Tab;*\">", "kept-image:")
  @TestData("<img src=\" kept-&#10;image:\">", "kept-image:")
  @TestData("<img src=\"*\">", "KEPT-IMAGE:0123")
  @TestData("<a href=\"&Tab;*\">1</a>", "kept-image:")
  @TestData("<svg><image xlink:href=\"&Tab;*\"/></svg>", "kept-image:")
  @TestData("<video src=\"*\"></video>", "kept-image:")
  @TestData("<template><img src=\"*\"></template>", "kept-image:")
  @TestData("<video poster=\"&Tab;*\"></video>", "kept-image:")
  @TestData("<body background=\"*\">", "kept-image:")
  @TestData("<object data=\"*\"></object>", "kept-image:")
  @TestData("<img srcset=\"* 1x\">", "kept-image:")
  @TestData("<img srcset=\"*\">", "kept-image:")
  @TestData("<img srcset=\"data:image/png;base64,AA== 1x,&#10;* 2x\">", "kept-image:")
  @TestData("<picture><source srcset=\"https://example.com/a.png, , *,\"></picture>", "kept-image:")
  @TestData("<img src=\"kept-image&#58;0123456789abcdef/a.png/1-bytes\">", "kept-image:0123456789abcdef/a.png/1-bytes")
  @TestData("<img srcset=\"kept-image&colon;0123456789abcdef/a.png/1-bytes 2x\">", "kept-image:0123456789abcdef/a.png/1-bytes")
  @TestData("<b style=\"background: url(kept-image\\3a 0123456789abcdef/a.png/1-bytes)\">1</b>", "kept-image:0123456789abcdef/a.png/1-bytes")
  @TestData("<b style=\"background: url(&Tab;*)\">1</b>", "kept-image:")
  @TestData("<style>.a { background: url(\"\\6b ept-image:\") }</style>", "kept-image:")
  @TestData("<b>*</b>", "kept-image:0123456789abcdef")
  @TestData("<b>*</b>", "kept-image:0123456789abcdef/a.png")
  public async refusesACutPictureTextInAnAddressHoweverItIsWrittenOrWithItsIdAnywhere(html: string, cut: string): Promise<void> {
    using pages = new PagesHarness();
    const refusal = `Refused The page's current version keeps no picture ${cut}. Copy the text exactly as teamrun_read_page gives it, `
      + "or show the page from a file that names the picture by its path.";
    const page = html.replace("*", cut);
    pages.file("a.html", "<p>1</p>");
    pages.file("new.html", page);
    const id = await pages.showAsync();

    Assert.areEqual(refusal, await pages.failureAsync(PagesHarness.show, { path: "new.html", title: "N" }));
    Assert.areEqual(refusal, await pages.failureAsync(PagesHarness.show, { path: "new.html", title: "N", page_id: id, base_version: 1 }));
    Assert.areEqual(refusal, await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: page }, "Sol"));
    Assert.areEqual(refusal,
      await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, edits: [{ find: "<p>1</p>", replace: page }] }, "Sol"));
    Assert.areEqual("<p>1</p> 1", await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async keepsAPictureInAPosterAndASrcsetAndRefusesItsTextWrittenInAnotherWay(): Promise<void> {
    using pages = new PagesHarness();
    const content = Buffer.from([1]);
    pages.file("a.png", content);
    pages.file("a.html", "<img src=\"a.png\">");
    const id = await pages.showAsync();
    const mark = /kept-image:[^"]+/u.exec(await PagesStoreTests.currentAsync(pages, id))?.[0] ?? String.empty;
    const data = PagesStoreTests.dataOf("a.png", content);
    const pageOf = (address: string): string => `<video poster="${address}"></video><img srcset="${address} 1x, ${address} 2x">`;
    const refusal = `Refused The page's current version keeps no picture ${mark}. Copy the text exactly as teamrun_read_page gives it, `
      + "or show the page from a file that names the picture by its path.";

    await pages.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: pageOf(mark) }, "Sol");
    const kept = readFileSync(pages.copyOf("c1", id), "utf8");
    const encoded = mark.replace(":", "&#58;");
    const answers: string[] = [];
    const refused = [`<img src="${encoded}">`, `<video poster="${encoded}"></video>`,
      `<img srcset="${mark} 1x, ${encoded} 2x">`, `<img srcset="${mark} 1x, kept-image: 2x">`];
    for (const html of refused) {
      pages.file("a.html", html);
      answers.push(await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 2, html }, "Sol"),
        await pages.failureAsync(PagesHarness.show, { path: "a.html", title: "A", page_id: id, base_version: 2 }));
    }

    Assert.areEqual(pageOf(data), kept);
    const cut = refusal.replace(mark, "kept-image:");
    Assert.areEqual([...Array.from({ length: 6 }, () => refusal), cut, cut].join("\n"), answers.join("\n"));
    Assert.areEqual(`${pageOf(mark)} 2`, await PagesStoreTests.currentAsync(pages, id));
  }

  @TestMethod
  public async refusesAPictureTextThePagesCurrentVersionDoesntKeepAndOneRepeatedPastTheLimit(): Promise<void> {
    using pages = new PagesHarness();
    pages.file("half.png", Buffer.alloc(PagesStoreTests.MAXIMUM_BYTES / 2));
    pages.file("a.html", "<img src=\"half.png\">");
    const id = await pages.showAsync();
    const read = (await pages.callAsync(PagesHarness.read, { page_id: id })).readString("html");
    const unknown = "kept-image:0123456789abcdef/a.png/3-bytes";
    const refusal = `Refused The page's current version keeps no picture ${unknown}. Copy the text exactly as teamrun_read_page gives it, `
      + "or show the page from a file that names the picture by its path.";
    pages.file("new.html", `<img src="${unknown}">`);

    Assert.areEqual(refusal, await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: `<img src="${unknown}">` }, "Sol"));
    Assert.areEqual(refusal, await pages.failureAsync(PagesHarness.show, { path: "new.html", title: "N" }));
    Assert.areEqual(PagesStoreTests.picturesTooLargeOf("half.png (2.5 MB)"),
      await pages.failureAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: read.repeat(1000) }, "Sol"));
    Assert.areEqual(`${read} 1`, await PagesStoreTests.currentAsync(pages, id));
  }

  private static dataOf(name: string, content: Buffer): string {
    return `data:image/png;name=${name};base64,${content.toString("base64")}`;
  }

  private static picturesTooLargeOf(largest: string): string {
    return "TooLarge The page is over 5 MB with its pictures, each counted every time the page names it, a third larger than its file. "
      + `The largest: ${largest}. Use smaller or more compressed pictures, or fewer of them.`;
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
    return "<style>@import url(https://unpkg.com/a.css);\r\n@import 'https://unpkg.com/a.css' print;\r\n@namespace url(gone);\r\n"
      + "/* background: url(gone.png) */ @font-face { font-family: F; src: url(https://unpkg.com/a.woff2), url( \"data:font/woff;base64,AA==\" ) }\r\n"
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
