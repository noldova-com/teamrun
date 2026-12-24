/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer } from "node:http";

import { MethodFailureException } from "@noldova/desktop.runtime";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CanvasView, PageMethodName, PageView } from "@noldova/teamrun.protocol";
import { Pages } from "@noldova/teamrun.runtime";

import { PagesHarness } from "../../fixtures/pages-harness.fixture.js";
import type { PageAnswer } from "../../fixtures/page-answer.fixture.js";
import { PagesServing } from "../../fixtures/pages-serving.fixture.js";
import { PipeAddressServer } from "../../fixtures/pipe-address-server.fixture.js";
import { RefusingServer } from "../../fixtures/refusing-server.fixture.js";

@TestClass
export class PageServerTests {
  private static readonly add: string = "teamrun_canvas_add_artboard";
  private static readonly frame: RegExp = new RegExp("<figure class=\"artboard\" id=\"[^\"]+\" style=\"([^\"]*)\"><figcaption>([^<]*)</figcaption>"
    + "<iframe title=\"[^\"]*\" src=\"([^\"]*)\"", "gu");
  private static readonly stagePolicy: RegExp =
    /^default-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-([A-Za-z0-9+/]{22}==)'$/u;
  private static readonly unsafeScript: RegExp = new RegExp("eval|Function\\(|setTimeout|setInterval|postMessage|\"message\"|innerHTML|outerHTML"
    + "|insertAdjacent|document\\.write|contentWindow|parent|\\btop\\b|opener|fetch|XMLHttpRequest|WebSocket|import\\(|location|cookie|Storage|nonce", "u");
  private static readonly stageScriptTag: RegExp = /<script src="\/canvas-stage\.js" nonce="([^"]*)" defer><\/script><\/head>/gu;
  private static readonly policy: string = "sandbox allow-scripts allow-modals allow-popups-to-escape-sandbox; default-src 'none'; base-uri 'none'; "
    + "form-action 'none'; frame-src 'none'; connect-src 'none'; script-src 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; "
    + "style-src 'unsafe-inline' https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com "
    + "https://fonts.gstatic.com; "
    + "font-src data: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com https://fonts.googleapis.com https://fonts.gstatic.com; "
    + "img-src data: blob:; media-src data: blob:";
  private static readonly host: RegExp = /\b(?:[a-z0-9-]+\.)+(?:com|net)\b/gu;

  @TestMethod
  public async servesTheCurrentVersionAndAKeptOneAtTheirAddressesUnderTheSandboxPolicyWithoutCaching(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>one</p>");
    const id = await harness.showAsync();
    await harness.callAsync(PagesHarness.edit, { page_id: id, base_version: 1, html: "<p>two</p>" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const current = await PageServerTests.openAsync(serving, id, null);
      const kept = await PageServerTests.openAsync(serving, id, 1);
      const answers = [await PagesServing.getAsync(current.address), await PagesServing.getAsync(kept.address)];

      Assert.areEqual("<p>two</p>,<p>one</p>", answers.map(t => t.body).join(","));
      Assert.isTrue(kept.address.startsWith(`${current.address}&v=1`));
      for (const answer of answers) {
        Assert.areEqual(200, answer.status);
        Assert.areEqual("text/html; charset=utf-8", answer.headers["content-type"]);
        Assert.areEqual(PageServerTests.policy, answer.headers["content-security-policy"]);
        Assert.areEqual("nosniff,no-referrer,no-store", [answer.headers["x-content-type-options"], answer.headers["referrer-policy"], answer.headers["cache-control"]].join(","));
      }
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async servesAPolicyThatLetsAPageLoadItsScriptsStylesAndFontsFromEverySourceThePageAndArtboardInstructionsName(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<link rel=\"stylesheet\" href=\"https://cdn.jsdelivr.net/npm/kit/dist/kit.css\">");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const answer = await PagesServing.getAsync((await PageServerTests.openAsync(serving, id, null)).address);
      const policy = String(answer.headers["content-security-policy"]).split("; ").map(t => t.split(" "));
      const scripts = policy.filter(t => t[0] === "script-src").flat().filter(t => t.startsWith("https://"));
      const styles = policy.filter(t => t[0] === "style-src").flat();
      const fonts = policy.filter(t => t[0] === "font-src").flat();
      const instructions = Pages.tools.filter(t => t.name === PagesHarness.show || t.name === PageServerTests.add).map(t => t.description);

      Assert.areEqual(2, instructions.length);
      for (const instruction of instructions) {
        const named = [...instruction.matchAll(PageServerTests.host)].map(t => `https://${t[0]}`);
        Assert.isTrue(named.length > 0 && instruction.includes("Google Fonts"), instruction);
        Assert.areEqual(scripts.join(" "), named.join(" "));
        Assert.areEqual(named.join(" "), named.filter(t => styles.includes(t) && fonts.includes(t)).join(" "));
      }
      Assert.isTrue(styles.includes("https://fonts.googleapis.com") && fonts.includes("https://fonts.gstatic.com"), policy.join("; "));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async refusesAnotherPagesKeyAWrongOrMissingKeyAnUnknownVersionACanvasAndAnyOtherPathOrParameterWith404AndNoBody(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    harness.file("b.html", "<p>b</p>");
    const first = await harness.showAsync("a.html");
    const second = await harness.showAsync("b.html");
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const address = new URL((await PageServerTests.openAsync(serving, first, null)).address);
      const key = address.searchParams.get("k") ?? String.empty;
      const at = (path: string): string => `${address.origin}${path}`;
      const answers = await Promise.all([
        at(`/pages/${second}?k=${key}`), at(`/pages/${first}`), at(`/pages/${first}?k=${key.slice(1)}`), at(`/pages/${first}?k=${key}x`),
        at(`/pages/${first}?k=${key}&v=9`), at(`/pages/${first}?k=${key}&v=0`), at(`/pages/${first}?k=${key}&v=one`), at(`/pages/${first}?k=${key}&k=${key}`),
        at(`/pages/${first}?k=${key}&x=1`), at(`/pages/${first}/more?k=${key}`), at(`/pages/unknown-page?k=${key}`), at(`/pages/${canvas}?k=${key}`),
        at(`/pages/${canvas}?k=${key}&v=1`), at("/"), at("/favicon.ico")
      ].map(t => PagesServing.getAsync(t)));

      for (const answer of answers)
        PageServerTests.expectRefused(answer, 404);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async refusesAnotherHostWith403AndAnyMethodButGetWith405(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const address = (await PageServerTests.openAsync(serving, id, null)).address;
      const port = new URL(address).port;
      const hosts = [await PagesServing.getAsync(address, `localhost:${port}`), await PagesServing.getAsync(address, `attacker.example:${port}`)];
      const methods = [await PagesServing.getAsync(address, undefined, "POST"), await PagesServing.getAsync(address, undefined, "HEAD")];

      for (const answer of hosts)
        PageServerTests.expectRefused(answer, 403);
      for (const answer of methods) {
        PageServerTests.expectRefused(answer, 405);
        Assert.areEqual("GET", answer.headers.allow);
      }
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async givesAPageAnotherKeyAtTheNextStartAndStopsServingOnceClosed(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const server = createServer();
    const first = new Pages(harness.connection, harness.data, harness.host, harness, server);
    const serving = new PagesServing();
    await first.serveAsync(serving, new ManualTimer());
    const before = (await PageServerTests.openAsync(serving, id, null)).address;
    const wasListening = server.listening;
    await first.closeAsync();
    const isListening = server.listening;

    const pages = harness.restart(harness.database);
    const again = new PagesServing();
    await pages.serveAsync(again, new ManualTimer());
    try {
      const after = (await PageServerTests.openAsync(again, id, null)).address;

      Assert.areEqual("true,false", [wasListening, isListening].join());
      Assert.areNotEqual(new URL(before).searchParams.get("k"), new URL(after).searchParams.get("k"));
      Assert.areEqual(200, (await PagesServing.getAsync(after)).status);
    }
    finally {
      await pages.closeAsync();
    }
  }

  @TestMethod
  public async answers500WithNoBodyWhenThePageCantBeRead(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const address = (await PageServerTests.openAsync(serving, id, null)).address;
      harness.database.run("UPDATE pages SET json = '{}' WHERE id = ?", id);

      PageServerTests.expectRefused(await PagesServing.getAsync(address), 500);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async logsAFailureOfTheListeningServerByKindAndKeepsServing(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const server = createServer();
    const pages = new Pages(harness.connection, harness.data, harness.host, { write: (t: string): void => void harness.lines.push(t) }, server);
    const serving = new PagesServing();
    await pages.serveAsync(serving, new ManualTimer());
    try {
      server.emit("error", Object.assign(new Error("Too many open files."), { code: "EMFILE" }));
      const opened = await PageServerTests.openAsync(serving, id, null);

      Assert.areEqual("The page server failed while serving pages (Error).", harness.lines.join("|"));
      Assert.areEqual(200, (await PagesServing.getAsync(opened.address)).status);
    }
    finally {
      await pages.closeAsync();
    }
  }

  @TestMethod
  public async logsAServerThatCantListenOrHasNoPortStillRegistersTheMethodsAndAnswersOpeningUnavailable(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const log = { write: (t: string): void => void harness.lines.push(t) };
    const refused = new Pages(harness.connection, harness.data, harness.host, log, new RefusingServer());
    const portless = new Pages(harness.connection, harness.data, harness.host, log, new PipeAddressServer());
    const serving = new PagesServing();
    const timer = new ManualTimer();
    await refused.serveAsync(serving, timer);
    await portless.serveAsync(new PagesServing(), timer);
    try {
      const failure = await Assert.throwsAsync(() => serving.callAsync("teamrun.pageOpen", { pageId: id, version: null }), MethodFailureException);

      Assert.areEqual(["The page server could not listen, so pages can't be shown (Error).",
        "The page server could not listen, so pages can't be shown (PageException)."].join("\n"), harness.lines.join("\n"));
      Assert.areEqual("Unavailable", failure.failure.code);
      Assert.areEqual(Object.values(PageMethodName).length, serving.methods.size);
      Assert.areEqual(0, timer.pending);
    }
    finally {
      await refused.closeAsync();
      await portless.closeAsync();
    }
  }

  @TestMethod
  public async servesACanvasStageWithItsFirstPagesShownArtboardsInPlaceEachFramingItsKeptPageUnderTheStagePolicy(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    harness.file("b.html", "<p>b</p>");
    harness.file("c.html", "<p>c</p>");
    const created = await harness.callAsync("teamrun_canvas_create", { title: "Plans & <options>", pages: ["Home", "Other"] });
    const canvas = created.readObject("canvas").readString("id");
    const other = created.readObject("manifest").readObjectArray("pages").filter(t => t.readString("name") === "Other").map(t => t.readString("id")).join();
    await harness.callAsync(PageServerTests.add,
      { canvas_id: canvas, base_version: 1, path: "a.html", title: "A \"first\"", x: 100, y: 60, width: 300, height: 200 });
    await harness.callAsync(PageServerTests.add, { canvas_id: canvas, base_version: 2, path: "b.html", title: "B", x: 500, y: 20, width: 200, height: 400 });
    const added = await harness.callAsync(PageServerTests.add,
      { canvas_id: canvas, base_version: 3, path: "c.html", title: "C", x: 0, y: 0, width: 50, height: 50 });
    const hidden = added.readObject("artboard").readString("id");
    await harness.callAsync(PageServerTests.add, { canvas_id: canvas, base_version: 4, path: "c.html", title: "Elsewhere", canvas_page: other, x: 0, y: 0 });
    await harness.callAsync("teamrun_canvas_arrange", { canvas_id: canvas, base_version: 5, artboards: [{ id: hidden, hidden: true }] });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const view = await PageServerTests.openCanvasAsync(serving, canvas, null);
      const stage = await PagesServing.getAsync(view.address);
      const frames = [...stage.body.matchAll(PageServerTests.frame)];
      const sources = frames.map(t => t.slice(3, 4).join(String.empty).replaceAll("&amp;", "&"));
      const artboards = await Promise.all(sources.map(t => PagesServing.getAsync(t)));

      Assert.areEqual(200, stage.status);
      Assert.isTrue(PageServerTests.stagePolicy.test(String(stage.headers["content-security-policy"])));
      Assert.areEqual("nosniff,no-referrer,no-store",
        [stage.headers["x-content-type-options"], stage.headers["referrer-policy"], stage.headers["cache-control"]].join(","));
      Assert.isTrue(stage.body.includes("<title>Plans &amp; &lt;options&gt;</title>"));
      Assert.isTrue(stage.body.includes("<main class=\"stage\" style=\"width: 696px; height: 520px\">"));
      Assert.areEqual(["left: 48px; top: 88px; width: 300px|A &quot;first&quot;", "left: 448px; top: 48px; width: 200px|B"].join(","),
        frames.map(t => t.slice(1, 3).join("|")).join(","));
      const placed = view.frames
        .map(t => `${t.title}@${String(t.x)},${String(t.y)} ${String(t.width)}x${String(t.height)} ${String(stage.body.includes(`id="${t.anchor}"`))}`);
      Assert.areEqual("696x520|A \"first\"@48,88 300x224 true|B@448,48 200x424 true", [`${String(view.width)}x${String(view.height)}`, ...placed].join("|"));
      Assert.areEqual(2, [...stage.body.matchAll(/sandbox="allow-scripts allow-modals allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"/gu)].length);
      Assert.areEqual("<p>a</p>,<p>b</p>", artboards.map(t => t.body).join(","));
      Assert.isTrue(sources.every(t => new URL(t).origin === new URL(view.address).origin && /\/pages\/[0-9a-f-]+\?k=[^&]+&v=1$/u.test(t)));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async servesAKeptCanvasVersionAndACanvasWithNoArtboardsAsAnEmptyStage(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await harness.callAsync(PageServerTests.add, { canvas_id: canvas, base_version: 1, path: "a.html", title: "A" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const kept = await PagesServing.getAsync((await PageServerTests.openCanvasAsync(serving, canvas, 1)).address);
      const current = await PagesServing.getAsync((await PageServerTests.openCanvasAsync(serving, canvas, null)).address);

      Assert.areEqual("200,200", [kept.status, current.status].join(","));
      Assert.isTrue(kept.body.includes("<p class=\"empty\">This canvas has no artboards yet.</p>"));
      Assert.isFalse(kept.body.includes("<iframe"));
      Assert.isTrue(current.body.includes("<iframe"));
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async refusesAStageWithAnotherCanvasKeyAPagesIdAnUnknownVersionOrAWrongKeyWith404AndAnUnreadableCanvasWith500(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const page = await harness.showAsync();
    const first = (await harness.callAsync("teamrun_canvas_create", { title: "One" })).readObject("canvas").readString("id");
    const second = (await harness.callAsync("teamrun_canvas_create", { title: "Two" })).readObject("canvas").readString("id");
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const address = (await PageServerTests.openCanvasAsync(serving, first, null)).address;
      const pageAddress = (await PageServerTests.openAsync(serving, page, null)).address;
      const answers = await Promise.all([address.replace(first, second), `${address}&v=9`, `${address}x`, address.slice(0, address.indexOf("?")),
        pageAddress.replace("/pages/", "/canvases/"), address.replace("/canvases/", "/pages/")].map(t => PagesServing.getAsync(t)));
      harness.database.run("UPDATE pages SET json = '{}' WHERE id = ?", first);

      Assert.isTrue(address.includes(`/canvases/${first}?k=`) && pageAddress.includes(`/pages/${page}?k=`));
      for (const answer of answers)
        PageServerTests.expectRefused(answer, 404);
      PageServerTests.expectRefused(await PagesServing.getAsync(address), 500);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  @TestMethod
  public async allowsTheStageOnlyItsOwnScriptByANonceNewToEachAnswerAndServesThatScriptAsAStaticFileWithoutHandlersEvalOrMessages(): Promise<void> {
    using harness = new PagesHarness();
    harness.file("a.html", "<p>a</p>");
    const canvas = (await harness.callAsync("teamrun_canvas_create", { title: "Options" })).readObject("canvas").readString("id");
    await harness.callAsync(PageServerTests.add, { canvas_id: canvas, base_version: 1, path: "a.html", title: "A" });
    const serving = new PagesServing();
    await harness.pages.serveAsync(serving, new ManualTimer());
    try {
      const address = (await PageServerTests.openCanvasAsync(serving, canvas, null)).address;
      const stages = [await PagesServing.getAsync(address), await PagesServing.getAsync(address), await PagesServing.getAsync(address)];
      const empty = await PagesServing.getAsync((await PageServerTests.openCanvasAsync(serving, canvas, 1)).address);
      const origin = new URL(address).origin;
      const script = await PagesServing.getAsync(`${origin}/canvas-stage.js`);
      const refused = await Promise.all([`${origin}/canvas-stage.js?k=1`, `${origin}/canvas-stage.js/`, `${origin}/pages/canvas-stage.js`]
        .map(t => PagesServing.getAsync(t)));
      const policies = stages.map(t => PageServerTests.stagePolicy.exec(String(t.headers["content-security-policy"]))?.[1] ?? String.empty);
      const tags = stages.map(t => [...t.body.matchAll(PageServerTests.stageScriptTag)].map(m => m[1]).join(","));

      Assert.isTrue(policies.every(t => t.length === 24));
      Assert.areEqual(policies.join(","), tags.join(","));
      Assert.areEqual(3, new Set(policies).size);
      Assert.isTrue(stages.every(t => t.body.split("<script").length === 2 && !/\son[a-z]+=/u.test(t.body)));
      Assert.isTrue(PageServerTests.stagePolicy.test(String(empty.headers["content-security-policy"])));
      Assert.isFalse(empty.body.includes("<script"));
      Assert.areEqual(200, script.status);
      Assert.areEqual("text/javascript; charset=utf-8", script.headers["content-type"]);
      Assert.areEqual("nosniff,no-referrer,no-store",
        [script.headers["x-content-type-options"], script.headers["referrer-policy"], script.headers["cache-control"]].join(","));
      Assert.isUndefined(script.headers["access-control-allow-origin"]);
      Assert.areEqual("same-origin", script.headers["cross-origin-resource-policy"]);
      Assert.isTrue(script.body.startsWith("\"use strict\";") && script.body.includes("scrollBy(x - event.clientX, y - event.clientY);"));
      Assert.isFalse(PageServerTests.unsafeScript.test(script.body));
      for (const answer of refused)
        PageServerTests.expectRefused(answer, 404);
    }
    finally {
      await harness.pages.closeAsync();
    }
  }

  private static async openAsync(serving: PagesServing, pageId: string, version: number | null): Promise<PageView> {
    return PageView.fromJson(JsonReader.fromValue(await serving.callAsync("teamrun.pageOpen", { pageId, version })).toJson());
  }

  private static async openCanvasAsync(serving: PagesServing, pageId: string, version: number | null): Promise<CanvasView> {
    return CanvasView.fromJson(JsonReader.fromValue(await serving.callAsync("teamrun.canvasOpen", { pageId, version })).toJson());
  }

  private static expectRefused(answer: PageAnswer, status: number): void {
    Assert.areEqual(status, answer.status);
    Assert.areEqual(String.empty, answer.body);
    Assert.isUndefined(answer.headers["content-security-policy"]);
    Assert.areEqual("nosniff,no-store", [answer.headers["x-content-type-options"], answer.headers["cache-control"]].join(","));
  }
}
