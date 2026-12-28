/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import { createServer, type Server, type ServerResponse } from "node:http";
import path from "node:path";

import "@noldova/context.core";
import { type Page, expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsTool } from "../fixtures/docs-tool.ts";
import { DocsWindow } from "../fixtures/docs-window.ts";
import { DownloadRecord } from "../fixtures/download-record.ts";
import { LinkedSite } from "../fixtures/linked-site.ts";
import { LocalServer } from "../fixtures/local-server.ts";
import { StoredFilters } from "../fixtures/stored-filters.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class Browser {
  public static readonly PORT: number = 41234;
  public static readonly ORIGIN: string = `http://127.0.0.1:${Browser.PORT}`;
  public static readonly TITLE: string = "Trail conditions";
  public static readonly ASK: string = "Check the trail conditions page and tell me which trails are open.";
  public static readonly ANSWER: string = "Ridge Loop and Lake Path are open. Summit Trail is closed for snow.";
  public static readonly PAGE: string = `<!doctype html><title>${Browser.TITLE}</title><h1>${Browser.TITLE}</h1>`
    + "<ul><li>Ridge Loop: open</li><li>Lake Path: open</li><li>Summit Trail: closed, snow</li></ul>";

  public static async serveAsync(page: string = Browser.PAGE): Promise<Server> {
    const server = createServer((_, response) => {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page);
    });
    await new Promise<void>(resolve => server.listen(Browser.PORT, "127.0.0.1", resolve));
    return server;
  }
}

class News {
  public static readonly TITLE: string = "Trail news";
  public static readonly ORIGIN: string = `http://trails.localhost:${Browser.PORT}`;
  public static readonly ASK: string = "Read the trail news and tell me what changed.";
  public static readonly ANSWER: string = "Summit Trail opens again on Saturday.";
  public static readonly RULES: readonly string[] = ["||ads.localhost^", "||metrics.localhost^", "||tracker.localhost^"];
  public static readonly BLOCKED: string = "10 requests blocked on this page";
  private static readonly SCRIPTS: ReadonlyMap<string, number> = new Map<string, number>().set("ads", 5).set("metrics", 3).set("tracker", 2);
  public static readonly SITES: string = [News.ORIGIN, ...[...News.SCRIPTS.keys()].map(t => `http://${t}.localhost:${Browser.PORT}`)].join(",");
  public static readonly PAGE: string = `<!doctype html><title>${News.TITLE}</title><style>body { background: #fff; color: #1f1f1f; }</style><h1>${News.TITLE}</h1><p>Summit Trail opens again on Saturday.</p>`
    + "<p>Ridge Loop and Lake Path stay open all week.</p>"
    + [...News.SCRIPTS].flatMap(([host, count]) => Array.from({ length: count }, (_, t) => `<script src="http://${host}.localhost:${Browser.PORT}/${t}.js"></script>`)).join("");
}

class Trails {
  public static readonly ORIGIN: string = `http://trails.localhost:${Browser.PORT}`;
  public static readonly NEWS: string = "Trail news";
  public static readonly CLOSURES: string = "Trail closures";
  public static readonly MAPS: string = "Trail maps";
  public static readonly TYPED: string = "trail";
  public static readonly MAP: string = "ridge-loop-map.pdf";
  public static readonly PHOTOS: string = "lake-path-photos.zip";
  public static readonly HOURS: string = "opening-hours.pdf";
  public static readonly RECEIVED: string = "9 of 24 MB";
  public static readonly QUESTION: string = `trails.localhost:${Browser.PORT} wants to use your camera.`;
  public static readonly CAMERA_SWITCH: string = "--use-fake-device-for-media-stream";
  private static readonly LINK: number = 40;
  private static readonly EDGE: number = 24;
  private static readonly MEGABYTE: number = 1_000_000;
  private static readonly PAGES: ReadonlyMap<string, string> = new Map<string, string>().set("/news", Trails.NEWS).set("/closures", Trails.CLOSURES).set("/maps", Trails.MAPS);

  public static async serveAsync(): Promise<Server> {
    const server = createServer((request, response) => {
      switch (request.url) {
        case `/${Trails.MAP}`:
          Trails.send(response, 2 * Trails.MEGABYTE, 2 * Trails.MEGABYTE);
          break;
        case `/${Trails.PHOTOS}`:
          Trails.send(response, 24 * Trails.MEGABYTE, 9 * Trails.MEGABYTE);
          break;
        case `/${Trails.HOURS}`:
          Trails.send(response, Trails.MEGABYTE, Trails.MEGABYTE);
          break;
        default:
          response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
          response.end(Trails.pageOf(Trails.PAGES.get(request.url ?? String.empty) ?? Trails.NEWS));
      }
    });
    await new Promise<void>(resolve => server.listen(Browser.PORT, "127.0.0.1", resolve));
    return server;
  }

  public static async openAsync(page: Page, url: string, title: string): Promise<void> {
    await DocsTeam.runCommandAsync(page, "Open browser");
    const field = page.locator(`${LinkedSite.FIELD}:visible`);
    await expect(field).toHaveValue("", { timeout: 30_000 });
    await field.click();
    await field.pressSequentially(url);
    await field.press("Enter");
    await expect(page.getByRole("tab", { name: title, exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(field).toHaveValue(url, { timeout: 30_000 });
  }

  public static async pressAsync(app: TeamRunApp, page: Page, link: number): Promise<void> {
    const at = { x: Trails.EDGE + Trails.LINK / 2, y: Trails.EDGE + (link + 0.5) * Trails.LINK };
    await expect.poll(() => app.electronApp.evaluate(({ webContents }, { shown, point }) =>
      webContents.getAllWebContents().find(t => t.getURL() === shown)?.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => "
        + `resolve(document.visibilityState === "visible" && document.elementFromPoint(${point.x}, ${point.y})?.tagName === "A"))))`),
    { shown: `${Trails.ORIGIN}/maps`, point: at }), { message: `the page's link ${link + 1} can take a click`, ...TeamRunApp.pollOf(30_000) }).toBe(true);
    const view = await page.locator(".nol-browser-page-view:visible").boundingBox();
    if (Object.isNull(view))
      throw new Error("The page's view isn't shown.");
    await page.mouse.click(view.x + at.x, view.y + at.y);
  }

  private static send(response: ServerResponse, length: number, sent: number): void {
    response.writeHead(200, { "content-type": "application/octet-stream", "content-disposition": "attachment", "content-length": length });
    response.write(Buffer.alloc(sent));
    if (sent === length)
      response.end();
  }

  private static pageOf(title: string): string {
    return `<!doctype html><title>${title}</title><style>body { margin: ${Trails.EDGE}px; font: 16px system-ui, sans-serif; background: #fff; color: #1f1f1f; } a { display: block; height: ${Trails.LINK}px; }</style>`
      + `<a href="/${Trails.MAP}">Ridge Loop map</a><a href="/${Trails.PHOTOS}">Lake Path photos</a>`;
  }
}

class Place {
  public readonly title: string;
  public readonly folder: string | null;
  public readonly url: string;
  private readonly host: string;
  private readonly color: string;
  private readonly letter: string;

  public constructor(host: string, path: string, title: string, color: string, folder: string | null) {
    this.host = `${host}.localhost:${Browser.PORT}`;
    this.url = `http://${this.host}/${path}`;
    this.title = title;
    this.color = color;
    this.folder = folder;
    this.letter = title.slice(0, 1);
  }

  public get origin(): string {
    return `http://${this.host}`;
  }

  public answers(host: string | undefined, url: string | undefined): boolean {
    return host === this.host && this.url === `${this.origin}${url}`;
  }

  public hasHost(host: string | undefined): boolean {
    return host === this.host;
  }

  public get icon(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="4" fill="${this.color}"/>`
      + `<text x="8" y="12" font-family="sans-serif" font-size="11" font-weight="700" text-anchor="middle" fill="#fff">${this.letter}</text></svg>`;
  }

  public get page(): string {
    return `<!doctype html><title>${this.title}</title><link rel="icon" type="image/svg+xml" href="/icon.svg"><style>body { background: #fff; color: #1f1f1f; }</style><h1>${this.title}</h1>`;
  }
}

class Kept {
  public static readonly FOLDER: string = "Weekend trip";
  public static readonly PLACES: readonly Place[] = [
    new Place("trails", "closures", "Trail closures", "#2e7d32", Kept.FOLDER),
    new Place("weather", "ridge", "Ridge weather for the weekend", "#1565c0", Kept.FOLDER),
    new Place("huts", "lake", "Lake Hut bookings", "#ad4e00", Kept.FOLDER),
    new Place("buses", "timetable", "Bus timetable", "#6a1b9a", null),
    new Place("trails", "news", "Trail news", "#2e7d32", null)
  ];
  public static readonly FAVORITES: readonly Place[] = Kept.PLACES.slice(0, 4);
  public static readonly CLOSED: readonly Place[] = Kept.PLACES.slice(2);
  private static readonly ICON_PATH: string = "/icon.svg";
  private static readonly BOX: string = "nol-browser-bookmark-box";

  public static async serveAsync(): Promise<Server> {
    const server = createServer((request, response) => {
      const { host } = request.headers;
      const isIcon = request.url === Kept.ICON_PATH;
      const place = Kept.PLACES.find(t => isIcon ? t.hasHost(host) : t.answers(host, request.url));
      response.writeHead(Object.isUndefined(place) ? 404 : 200, { "content-type": isIcon ? "image/svg+xml" : "text/html; charset=utf-8" });
      response.end(isIcon ? place?.icon : place?.page);
    });
    await new Promise<void>(resolve => server.listen(Browser.PORT, "127.0.0.1", resolve));
    return server;
  }

  public static async addFolderAsync(page: Page): Promise<void> {
    await DocsTeam.runCommandAsync(page, "Show bookmarks");
    await page.locator("nol-browser-bookmarks").getByRole("button", { name: "New folder…", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("input.nol-browser-bookmark-name").fill(Kept.FOLDER);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("treeitem", { name: Kept.FOLDER, exact: true })).toBeVisible();
  }

  public static async closeAsync(page: Page, place: Place): Promise<void> {
    const tab = page.getByRole("tab", { name: place.title, exact: true });
    await tab.hover();
    await tab.getByRole("button", { name: `Close ${place.title}`, exact: true }).click();
    await expect(tab).toHaveCount(0);
  }

  public static async keepAsync(page: Page, place: Place, isFavorite: boolean = false): Promise<void> {
    await Trails.openAsync(page, place.url, place.title);
    await page.getByRole("button", { name: "Add to bookmarks", exact: true }).filter({ visible: true }).click();
    const box = page.locator(Kept.BOX);
    await expect(box.getByRole("textbox")).toHaveValue(place.title);
    if (!Object.isNull(place.folder)) {
      await box.locator(".nol-select-button").click();
      await page.getByRole("option", { name: place.folder }).click();
      await expect(box.locator(".nol-select-button")).toContainText(place.folder);
    }
    if (isFavorite) {
      await box.getByText("Show on the new tab page", { exact: true }).click();
      await expect(box.getByRole("checkbox")).toBeChecked();
    }
    await box.getByRole("button", { name: "Done", exact: true }).click();
    await expect(box).toHaveCount(0);
  }
}

test("the browser page's shots of ad blocking: Site details with what was blocked on the page, the settings and the filter lists", async ({ app }) => {
  const server = await Browser.serveAsync(News.PAGE);
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const scene = new DocsScene().tools(News.ASK, [new DocsTool("browser_navigate", { url: `${News.ORIGIN}/` })], News.ANSWER);
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SHOT_SWITCHES);
    await DocsTeam.seedAsync(app, page, scene);
    await app.nameLocalSitesAsync(News.SITES);
    const settings = page.locator("nol-settings");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await TeamRunApp.chooseSettingsPageAsync(page, "Filter lists");
    const lists = settings.locator("nol-browser-filter-lists");
    await expect(lists.locator(".list")).toHaveCount(8, { timeout: 30_000 });
    await expect(lists.getByRole("button", { name: "Update now", exact: true })).toBeEnabled();
    await expect(lists.locator(".failure")).toBeEmpty();
    await DocsShot.takeAroundAsync(page, "browser-filter-lists", lists);
    const tab = page.getByRole("tab", { name: "Settings", exact: true });
    await tab.hover();
    await tab.getByRole("button", { name: "Close Settings", exact: true }).click();
    await expect(tab).toHaveCount(0);

    await app.submitAsync(News.ASK);
    const news = page.getByRole("tab", { name: News.TITLE, exact: true });
    await expect(news).toBeVisible({ timeout: 60_000 });
    await news.click();
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    const shield = page.locator("button.nol-browser-toolbar-blocking");
    await expect(shield).toHaveAccessibleName(News.BLOCKED, { timeout: 60_000 });
    await shield.click();
    const details = page.locator(".nol-browser-site-details");
    await expect(details).toContainText(News.BLOCKED);
    await DocsShot.takeAsync(page, "browser-site-details");
    await details.getByRole("button", { name: "Close site details", exact: true }).click();
    await expect(details).toHaveCount(0);

    await DocsWindow.sizeAsync(app, DocsWindow.TALL);
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await TeamRunApp.chooseSettingsPageAsync(page, "Browser");
    const ads = settings.getByRole("region", { name: "Ads and trackers", exact: true });
    await DocsShot.takeAroundAsync(page, "browser-ads-settings", ads);
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shots: a chat with its Browser page in a tab of its own and the reply's Browser steps, and a page's toolbar", async ({ app }) => {
  const server = await Browser.serveAsync();
  try {
    const scene = new DocsScene().tools(Browser.ASK,
      [new DocsTool("browser_navigate", { url: `${Browser.ORIGIN}/` }), new DocsTool("browser_snapshot", {})], Browser.ANSWER);
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SHOT_SWITCHES);
    const team = await DocsTeam.seedAsync(app, page, scene);
    await app.nameLocalSitesAsync(Browser.ORIGIN);
    const settings = page.getByRole("tab", { name: "Settings", exact: true });
    await settings.hover();
    await settings.getByRole("button", { name: "Close Settings", exact: true }).click();
    await expect(settings).toHaveCount(0);

    await app.submitAsync(Browser.ASK);
    const tab = page.getByRole("tab", { name: Browser.TITLE, exact: true });
    await expect(tab).toBeVisible({ timeout: 60_000 });
    await DocsTeam.openAsync(page, DocsTeam.CHAT);
    const reply = team.panel.locator("nol-teamrun-history-message").filter({ hasText: Browser.ANSWER });
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await reply.locator(".activity-toggle").click();
    await expect(reply.locator(".activity-toggle")).toHaveAttribute("aria-expanded", "true");
    await reply.locator("[aria-expanded='false']").first().click();
    await expect(reply.getByText(Browser.ORIGIN.replace("http://", "")).first()).toBeVisible({ timeout: 60_000 });
    await expect(tab).toBeVisible();
    await expect(team.panel.getByRole("combobox", { name: "Message", exact: true })).toHaveValue("");
    await DocsShot.takeAsync(page, "browser-chat-page");
    await ChatDocks.expandDockAsync(page, "Left");
    await ChatDocks.expandDockAsync(page, "Right");

    writeFileSync(path.join(team.folder, "options.html"), "<!doctype html><title>Options</title><h1>Trail options</h1>");
    await app.submitAsync(`${CodexDouble.PAGE_PREFIX}options.html`);
    await expect(page.getByRole("tab", { name: CodexDouble.PAGE_TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
    const toolbar = page.locator("nol-teamrun-page-document .nol-teamrun-page-toolbar");
    await expect(toolbar.locator(".nol-teamrun-page-name")).toHaveText(CodexDouble.PAGE_TITLE, { timeout: 60_000 });
    await DocsShot.takeAsync(page, "browser-page-tab", toolbar);
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shots of the person's own tab: the list under the address field and the downloads", async ({ app }) => {
  const server = await Trails.serveAsync();
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const page = await app.openChatAsync({}, [], DocsScene.SHOT_SWITCHES);
    const folder = path.join(app.work, "downloads");
    await app.electronApp.evaluate(({ app: electron }, place) => electron.setPath("downloads", place), folder);
    await app.nameLocalSitesAsync(Trails.ORIGIN);
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await Trails.openAsync(page, `${Trails.ORIGIN}/news`, Trails.NEWS);
    await Trails.openAsync(page, `${Trails.ORIGIN}/closures`, Trails.CLOSURES);
    await Trails.openAsync(page, `${Trails.ORIGIN}/maps`, Trails.MAPS);
    const pane = page.locator("nol-browser-page:visible");
    await DocsWindow.fitColumnAsync(app, pane);

    const field = page.locator(`${LinkedSite.FIELD}:visible`);
    await field.click();
    await field.press("ControlOrMeta+a");
    await field.pressSequentially(Trails.TYPED);
    const choices = page.locator(".nol-browser-toolbar-suggestions");
    await expect(choices).toContainText("DuckDuckGo");
    await expect(choices).toContainText(Trails.NEWS);
    await expect(choices).toContainText(Trails.CLOSURES);
    await DocsShot.takeDownToAsync(app, "browser-address-list", pane, choices);
    await field.press("Escape");
    await expect(choices).toHaveCount(0);
    await field.press("Escape");
    await expect(field).toHaveValue(`${Trails.ORIGIN}/maps`);

    await DownloadRecord.runAsync(app.electronApp, page, `${Trails.ORIGIN}/maps`, async record => {
      await app.electronApp.evaluate(({ webContents }, { shown, file }) =>
        webContents.getAllWebContents().find(t => t.getURL() === shown)?.executeJavaScript(`location.href = ${JSON.stringify(file)}; true`),
      { shown: `${Trails.ORIGIN}/maps`, file: `/${Trails.HOURS}` });
      const downloads = page.locator("nol-browser-downloads");
      const allow = downloads.getByRole("button", { name: `Download: ${Trails.HOURS}`, exact: true });
      await expect(allow).toBeVisible({ timeout: 30_000 });
      await downloads.getByRole("button", { name: "Close downloads", exact: true }).click();
      await expect(downloads).toHaveCount(0);
      await Trails.pressAsync(app, page, 0);
      await expect.poll(() => existsSync(path.join(folder, Trails.MAP)), { message: "the map is downloaded", timeout: 30_000 }).toBe(true);
      await Trails.pressAsync(app, page, 1);
      await page.getByRole("button", { name: "Downloads", exact: true }).click();
      await expect(allow).toBeVisible();
      await expect(downloads.getByRole("button", { name: `Open: ${Trails.MAP}`, exact: true })).toBeVisible();
      await expect(downloads.getByRole("button", { name: `Pause: ${Trails.PHOTOS}`, exact: true })).toBeVisible();
      await expect(downloads).toContainText(Trails.RECEIVED, { timeout: 30_000 });
      await DocsShot.takeDownToAsync(app, "browser-downloads", pane, downloads);

      for (const file of [Trails.HOURS, Trails.PHOTOS]) {
        const cancel = downloads.getByRole("button", { name: `Cancel: ${file}`, exact: true });
        await record.pressAsync(`Cancel: ${file}`);
        await expect(cancel).toHaveCount(0);
      }
    });
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shots of a page's zoom panel and of the More menu with the developer tools", async ({ app }) => {
  const server = await Trails.serveAsync();
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const page = await app.openChatAsync({}, [], DocsScene.SHOT_SWITCHES);
    await app.nameLocalSitesAsync(Trails.ORIGIN);
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await Trails.openAsync(page, `${Trails.ORIGIN}/news`, Trails.NEWS);
    const pane = page.locator("nol-browser-page:visible");
    await DocsWindow.fitColumnAsync(app, pane);

    const panel = pane.getByRole("group", { name: "Zoom", exact: true });
    for (const zoom of ["110%", "125%"]) {
      await app.electronApp.evaluate(({ webContents }, { shown, modifier }) => {
        const view = webContents.getAllWebContents().find(t => t.getURL() === shown);
        for (const type of ["keyDown", "keyUp"] as const)
          view?.sendInputEvent({ type, keyCode: "=", modifiers: [modifier] });
      }, { shown: `${Trails.ORIGIN}/news`, modifier: process.platform === "darwin" ? "meta" as const : "control" as const });
      await expect(panel).toContainText(zoom, { timeout: 30_000 });
    }
    // The panel stays while the pointer is on it, here on the zoom, so no button is drawn as pointed at.
    await panel.getByText("125%", { exact: true }).hover();
    await DocsShot.takeDownToAsync(app, "browser-zoom-panel", pane, panel);
    await panel.getByRole("button", { name: "Reset", exact: true }).click();
    await page.mouse.move(0, 0);
    await expect(panel).toBeHidden();

    await pane.getByRole("button", { name: "More", exact: true }).click();
    const menu = page.getByRole("menu").filter({ has: page.getByRole("menuitem", { name: "Developer tools" }) });
    await menu.getByRole("menuitem", { name: "Developer tools" }).hover();
    await DocsShot.takeDownToAsync(app, "browser-developer-tools", pane, menu);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shot of a site that asks for the camera, in a tab of the person's own", async ({ app }) => {
  const server = await Trails.serveAsync();
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const page = await app.openChatAsync({}, [], [...DocsScene.SHOT_SWITCHES, Trails.CAMERA_SWITCH]);
    await app.nameLocalSitesAsync(Trails.ORIGIN);
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await Trails.openAsync(page, `${Trails.ORIGIN}/news`, Trails.NEWS);
    const pane = page.locator("nol-browser-page:visible");
    await DocsWindow.fitColumnAsync(app, pane);
    await app.electronApp.evaluate(({ webContents }, shown) =>
      webContents.getAllWebContents().find(t => t.getURL() === shown)?.executeJavaScript("void navigator.mediaDevices.getUserMedia({ video: true }).catch(() => null); true", true),
    `${Trails.ORIGIN}/news`);
    const question = page.getByRole("group", { name: Trails.QUESTION, exact: true });
    await expect(question).toBeVisible({ timeout: 30_000 });
    await page.locator(`${LinkedSite.FIELD}:visible`).blur();
    await page.mouse.move(0, 0);
    await DocsShot.takeDownToAsync(app, "browser-site-question", pane, question);
    await question.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(question).toHaveCount(0);
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shots of what the person keeps: the bookmarks, in a folder and beside it, and the history", async ({ app }) => {
  const server = await Kept.serveAsync();
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const page = await app.openChatAsync({}, [], DocsScene.SHOT_SWITCHES);
    await app.nameLocalSitesAsync([...new Set(Kept.PLACES.map(t => t.origin))].join(","));
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await Kept.addFolderAsync(page);
    for (const place of Kept.PLACES)
      await Kept.keepAsync(page, place);

    await DocsTeam.runCommandAsync(page, "Show bookmarks");
    const bookmarks = page.locator("nol-browser-bookmarks");
    const folder = bookmarks.getByRole("treeitem", { name: Kept.FOLDER, exact: true });
    await expect(folder).toBeVisible();
    if (await folder.getAttribute("aria-expanded") === "false")
      await folder.click();
    await expect(bookmarks.getByRole("treeitem")).toHaveCount(Kept.PLACES.length + 1);
    await expect(bookmarks.locator("img.image")).toHaveCount(Kept.PLACES.length, { timeout: 30_000 });
    await DocsWindow.fitColumnAsync(app, bookmarks);
    await page.mouse.move(0, 0);
    await folder.blur();
    await expect(bookmarks.locator(".row:hover, .row:focus-within")).toHaveCount(0);
    await DocsShot.takeAsync(page, "browser-bookmarks", bookmarks);

    await DocsTeam.runCommandAsync(page, "Show history");
    const history = page.locator("nol-browser-history");
    await expect(history.locator(".row .title")).toHaveText(Kept.PLACES.map(t => t.title).reverse(), { timeout: 30_000 });
    await expect(history.locator("img.image")).toHaveCount(Kept.PLACES.length, { timeout: 30_000 });
    await DocsShot.takeAsync(page, "browser-history", history);
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});

test("the browser page's shot of a new tab: the favorites and the tabs the person closed last", async ({ app }) => {
  const server = await Kept.serveAsync();
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const page = await app.openChatAsync({}, [], DocsScene.SHOT_SWITCHES);
    await app.nameLocalSitesAsync([...new Set(Kept.PLACES.map(t => t.origin))].join(","));
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await Kept.addFolderAsync(page);
    for (const place of Kept.FAVORITES)
      await Kept.keepAsync(page, place, true);
    for (const place of Kept.PLACES.filter(t => !Kept.FAVORITES.includes(t)))
      await Trails.openAsync(page, place.url, place.title);
    for (const place of Kept.CLOSED)
      await Kept.closeAsync(page, place);

    await DocsTeam.runCommandAsync(page, "Open browser");
    const pane = page.locator("nol-browser-page:visible");
    const start = pane.locator("nol-browser-new-page");
    await expect(start.locator(".tile .name")).toHaveText(Kept.FAVORITES.map(t => t.title), { timeout: 30_000 });
    await expect(start.locator(".row .name")).toHaveText(Kept.CLOSED.map(t => t.title).reverse());
    await expect(start.locator("img.image")).toHaveCount(Kept.FAVORITES.length + Kept.CLOSED.length, { timeout: 30_000 });
    await DocsWindow.fitColumnAsync(app, pane);
    await page.mouse.move(0, 0);
    await DocsShot.takeDownToAsync(app, "browser-new-tab", pane, start.locator("section").last());
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    await LocalServer.closeAsync(server);
  }
});
