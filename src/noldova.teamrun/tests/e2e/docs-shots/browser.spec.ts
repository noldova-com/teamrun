/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import path from "node:path";

import { expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { DocsTeam } from "../fixtures/docs-team.ts";
import { DocsTool } from "../fixtures/docs-tool.ts";
import { DocsWindow } from "../fixtures/docs-window.ts";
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

test("the browser page's shots of ad blocking: Site details with what was blocked on the page, the settings and the filter lists", async ({ app }) => {
  const server = await Browser.serveAsync(News.PAGE);
  try {
    await StoredFilters.writeAsync(app.dataFolder, News.RULES);
    const scene = new DocsScene().tools(News.ASK, [new DocsTool("browser_navigate", { url: `${News.ORIGIN}/` })], News.ANSWER);
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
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
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await DocsWindow.sizeAsync(app, DocsWindow.TALL);
    await TeamRunApp.chooseSettingsPageAsync(page, "Browser");
    const ads = settings.getByRole("region", { name: "Ads and trackers", exact: true });
    await ads.scrollIntoViewIfNeeded();
    if (!Object.isNull(DocsShot.folder))
      await expect(ads, "the whole group, which the shot shows").toBeInViewport({ ratio: 1 });
    await DocsShot.takeAroundAsync(page, "browser-ads-settings", ads);
    await DocsWindow.sizeAsync(app, DocsWindow.HEIGHT);
    await ChatDocks.expandDockAsync(page, "Left");
    await ChatDocks.expandDockAsync(page, "Right");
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
    await expect(page.locator(".nol-browser-site-details")).toContainText(News.BLOCKED);
    await DocsShot.takeAsync(page, "browser-site-details");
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
    const page = await app.openChatAsync(scene.variablesIn(app.work), [], DocsScene.SCALE_SWITCHES);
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
