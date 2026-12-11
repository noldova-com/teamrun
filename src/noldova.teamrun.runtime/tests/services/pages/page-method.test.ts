/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureCode } from "@noldova/desktop.protocol";
import { MethodFailureException } from "@noldova/desktop.runtime";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";
import { type JsonValue, JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CanvasView, Page, PageView } from "@noldova/teamrun.protocol";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";

@TestClass
export class PageMethodTests {
  private static readonly sources: string = "https://cdnjs.cloudflare.com,https://cdn.jsdelivr.net,https://unpkg.com,https://fonts.googleapis.com,https://fonts.gstatic.com";

  @TestMethod
  public async opensAPageWithItsVersionsNewestFirstAndGivesItsOwnViewsTheOriginsEveryPageViewGotOnStart(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    await harness.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" }, "Sol");
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id), PagesServing.viewOf("v2", "another-page"), PagesServing.viewOf("v3", id, "image"),
      PagesServing.viewOf("v4", id)];
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const view = PageView.fromJson(await serving.callAsync("teamrun.pageOpen", { pageId: id, version: null }));
      const origin = new URL(view.address).origin;

      Assert.areEqual("2:Sol,1:Opus", view.versions.map(t => `${String(t.version)}:${t.editedBy.name}`).join(","));
      Assert.areEqual(2, view.version);
      Assert.areEqual(harness.copyOf("c1", id), view.file);
      Assert.isTrue(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
      const allowed = `${origin},${PageMethodTests.sources}`;
      Assert.areEqual(`v1:${allowed};v2:${allowed};v4:${allowed};v1:${allowed};v4:${allowed}`,
        serving.allowed.map(t => `${t.viewId}:${t.origins.join(",")}`).join(";"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async opensACanvasAtItsStagesAddressWithItsVersionsNewestFirstItsStagesSizeAndFramesAndGivesItsViewsTheOrigins(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await harness.callAsync("teamrun_canvas_add_artboard", { canvas_id: canvas, base_version: 1, path: "a.html", title: "A" }, "Sol");
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", canvas, "canvas"), PagesServing.viewOf("v2", canvas, "image"), PagesServing.viewOf("v3", "another", "canvas")];
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const view = CanvasView.fromJson(await serving.callAsync("teamrun.canvasOpen", { pageId: canvas, version: null }));
      const kept = CanvasView.fromJson(await serving.callAsync("teamrun.canvasOpen", { pageId: canvas, version: 1 }));
      const origin = new URL(view.address).origin;
      const allowed = `${origin},${PageMethodTests.sources}`;

      Assert.areEqual("2:Sol,1:Opus", view.versions.map(t => `${String(t.version)}:${t.editedBy.name}`).join(","));
      Assert.areEqual(`${canvas},2,1`, [view.page.id, view.version, kept.version].join(","));
      Assert.isTrue(view.address.startsWith(`${origin}/canvases/${canvas}?k=`));
      Assert.areEqual(`${view.address}&v=1`, kept.address);
      const frames = view.frames
        .map(t => `${t.title}@${String(t.x)},${String(t.y)} ${String(t.width)}x${String(t.height)} ${t.anchor.replace(t.artboardId, "id")}`);
      Assert.areEqual("1376x920 A@48,48 1280x824 artboard-id", [`${String(view.width)}x${String(view.height)}`, ...frames].join(" "));
      Assert.areEqual("96x96 0", `${String(kept.width)}x${String(kept.height)} ${String(kept.frames.length)}`);
      Assert.areEqual(`v1:${allowed};v3:${allowed};v1:${allowed};v1:${allowed}`, serving.allowed.map(t => `${t.viewId}:${t.origins.join(",")}`).join(";"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async refusesToOpenAPageOrAnUnknownVersionAsACanvasAsNotFoundAndAnyCanvasOnceTheServerStopsAsUnavailable(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const page = await harness.showAsync();
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    const asPage = await Assert.throwsAsync(() => serving.callAsync("teamrun.canvasOpen", { pageId: page, version: null }), MethodFailureException);
    const unknown = await Assert.throwsAsync(() => serving.callAsync("teamrun.canvasOpen", { pageId: canvas, version: 4 }), MethodFailureException);
    await harness.pages.closeAsync();
    const stopped = await Assert.throwsAsync(() => serving.callAsync("teamrun.canvasOpen", { pageId: canvas, version: null }), MethodFailureException);

    Assert.areEqual([FailureCode.NotFound, FailureCode.NotFound, FailureCode.Unavailable].join(","),
      [asPage, unknown, stopped].map(t => t.failure.code).join(","));
    Assert.areEqual("That id is a page, not a canvas. Use teamrun_canvas_create to make a canvas.", asPage.failure.message);
  }

  @TestMethod
  public async opensAPageWhenItsViewsCantBeListedOrGivenOriginsAndLogsEachByTheErrorsKind(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      serving.webViews.answer("setAllowedOriginsAsync", () => Promise.reject(new RangeError("Gone.")));
      const unset = PageView.fromJson(await serving.callAsync("teamrun.pageOpen", { pageId: id, version: null }));
      const failure: unknown = "No views.";
      serving.webViews.answer("list", () => {
        throw failure;
      });
      const unlisted = PageView.fromJson(await serving.callAsync("teamrun.pageOpen", { pageId: id, version: null }));

      Assert.areEqual(`${id},${id}`, `${unset.page.id},${unlisted.page.id}`);
      Assert.areEqual(["A page view's origins could not be set (RangeError).", "The page views could not be listed to set their origins (string)."].join("\n"),
        harness.lines.join("\n"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async refusesAnOpenThatPagesClosedDuringAndGivesNoViewOriginsAfterTheyWereCleared(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    serving.views = [PagesServing.viewOf("v1", id)];
    await harness.pages.serveAsync(serving, new ManualTimer());
    const refusing = Assert.throwsAsync(() => serving.callAsync("teamrun.pageOpen", { pageId: id, version: null }), MethodFailureException);

    await harness.pages.closeAsync();
    const refused = await refusing;

    Assert.areEqual(`${FailureCode.Unavailable} The page server isn't running, so the page can't be shown. Restart the app to try again.`,
      `${refused.failure.code} ${refused.failure.message}`);
    Assert.areEqual("v1:", serving.allowed.slice(1).map(t => `${t.viewId}:${t.origins.join(",")}`).join(";"));
  }

  @TestMethod
  public async listsThePagesAndCanvasesATeammateMadeOrLastEditedLatestChangeFirstLeavingOutArtboardsAndRefusesABlankTeammate(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const first = await harness.showAsync();
    const taken = await harness.showAsync("a.html", "c2");
    const other = await harness.showAsync("a.html", "c2", "Sol");
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await harness.callAsync("teamrun_canvas_add_artboard", { canvas_id: canvas, base_version: 1, path: "a.html", title: "A" });
    await harness.callAsync(PagesHarness.edit, { page_id: taken, base_version: 1, html: "<p>two</p>" }, "Sol", "c2");
    await harness.callAsync(PagesHarness.edit, { page_id: first, base_version: 1, html: "<p>two</p>" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const idsOf = async (teammateId: string): Promise<string> => JsonReader.fromValue({ items: await serving.callAsync("teamrun.pageEditedList", { teammateId }) })
        .readObjectArray("items").map(t => t.readString("id")).join(",");
      const edited = [await idsOf("t-opus"), await idsOf("t-sol")];
      await serving.callAsync("teamrun.pageRestore", { pageId: taken, version: 1 });
      const listed = [await idsOf("t-opus"), await idsOf("t-sol"), await idsOf("t-nobody")];
      const refused = await serving.callAsync("teamrun.pageEditedList", { teammateId: " " }).then(() => null, (error: unknown) => error);

      Assert.areEqual(JSON.stringify([`${first},${taken},${canvas}`, `${taken},${other}`]), JSON.stringify(edited));
      Assert.areEqual(JSON.stringify([`${taken},${first},${canvas}`, other, ""]), JSON.stringify(listed));
      Assert.isTrue(refused instanceof MethodFailureException);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async readsTheCurrentVersionsOrAKeptVersionsHtml(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    await harness.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      Assert.areEqual("<p>two</p>", await serving.callAsync("teamrun.pageRead", { pageId: id, version: null }));
      Assert.areEqual("<p>one</p>", await serving.callAsync("teamrun.pageRead", { pageId: id, version: 1 }));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async restoresAKeptVersionAsThePagesNextVersionByThePersonAndSendsPageUpdated(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    await harness.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" }, "Sol");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const restored = Page.fromJson(await serving.callAsync("teamrun.pageRestore", { pageId: id, version: 1 }));
      const read = await harness.callAsync(PagesHarness.read, { page_id: id });

      Assert.areEqual("3,You,null,Opus", [restored.version, restored.editedBy.name, String(restored.editedBy.teammateId), restored.madeBy.name].join(","));
      Assert.areEqual("<p>one</p>", read.readString("html"));
      Assert.areEqual(JSON.stringify([restored.toJson()]), JSON.stringify(serving.publishedOf("teamrun.pageUpdated")));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async restoresTwiceAtOnceAsTwoNextVersionsWithoutLosingEither(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    await harness.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" }, "Sol");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const restored = await Promise.all([serving.callAsync("teamrun.pageRestore", { pageId: id, version: 1 }),
        serving.callAsync("teamrun.pageRestore", { pageId: id, version: 2 })]);
      const kept = [await harness.callAsync(PagesHarness.read, { page_id: id, version: 3 }), await harness.callAsync(PagesHarness.read, { page_id: id })];

      Assert.areEqual("3,4", restored.map(t => Page.fromJson(t).version).sort((a, b) => a - b).join(","));
      Assert.areEqual("3 <p>one</p>,4 <p>two</p>", kept.map(t => `${String(t.readInteger("version"))} ${t.readString("html")}`).sort().join(","));
      Assert.areEqual(2, serving.publishedOf("teamrun.pageUpdated").length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async answersNotFoundForAnUnknownPageOrVersionAndInvalidParamsForAMalformedRequestOrARestoreWithoutAVersion(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const codeOf = async (method: string, payload: JsonValue): Promise<string> =>
        (await Assert.throwsAsync(() => serving.callAsync(method, payload), MethodFailureException)).failure.code;
      const codes = [
        await codeOf("teamrun.pageOpen", { pageId: "p-unknown", version: null }),
        await codeOf("teamrun.pageOpen", { pageId: id, version: 9 }),
        await codeOf("teamrun.pageRead", { pageId: id, version: 9 }),
        await codeOf("teamrun.pageRestore", { pageId: "p-unknown", version: 1 }),
        await codeOf("teamrun.pageOpen", { pageId: " ", version: null }),
        await codeOf("teamrun.pageOpen", { pageId: id, version: 0 }),
        await codeOf("teamrun.pageRead", "page"),
        await codeOf("teamrun.pageRestore", { pageId: id, version: null }),
        await codeOf("teamrun.pageList", { chatId: " " })
      ];

      Assert.areEqual("NotFound,NotFound,NotFound,NotFound,InvalidParams,InvalidParams,InvalidParams,InvalidParams,InvalidParams", codes.join(","));
      Assert.areEqual(0, serving.publishedOf("teamrun.pageUpdated").length);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async listsAChatsPagesTheMostRecentlyChangedFirstAndNoneOfAnotherChat(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    harness.file("b.html", "<p>b</p>");
    const first = await harness.showAsync("a.html");
    const second = await harness.showAsync("b.html");
    await harness.showAsync("a.html", "c2");
    await harness.callAsync(PagesHarness.edit, { page_id: first, base_version: 1, html: "<p>a2</p>" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const listed = await serving.callAsync("teamrun.pageList", { chatId: "c1" });
      const none = await serving.callAsync("teamrun.pageList", { chatId: "c3" });

      Assert.areEqual(`${first}:2,${second}:1`, (Array.isArray(listed) ? listed : []).map(t => `${Page.fromJson(t).id}:${String(Page.fromJson(t).version)}`).join(","));
      Assert.areEqual("[]", JSON.stringify(none));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async opensAPageFromItsIdAloneWhateverItsChat(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync("a.html", "c2");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const view = PageView.fromJson(JsonReader.fromValue(await serving.callAsync("teamrun.pageOpen", { pageId: id, version: 1 })).toJson());

      Assert.areEqual("c2", view.page.chatId);
      Assert.isTrue(view.address.endsWith("&v=1"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }
}
