/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect, type Page } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

interface IGroupPlace {
  readonly side: string | null;
  readonly tabs: readonly (string | null)[];
  readonly shown: string | null;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

class DockGroup {
  public readonly side: string | null;
  public readonly tabs: readonly (string | null)[];
  public readonly shown: string | null;

  public constructor(side: string | null, tabs: readonly (string | null)[], shown: string | null) {
    this.side = side;
    this.tabs = tabs;
    this.shown = shown;
  }
}

const EXPECTED: readonly DockGroup[] = [
  new DockGroup("Left", ["view/teamrun.projects"], "view/teamrun.projects"),
  new DockGroup("Right", ["view/teamrun.backgroundTasks", "view/teamrun.pages", "view/git.view"], "view/teamrun.backgroundTasks"),
  new DockGroup("Right", ["view/teamrun.plan", "view/teamrun.subAgents"], "view/teamrun.plan"),
  new DockGroup("Bottom", ["view/teamrun.activity", "view/teamrun.changes"], "view/teamrun.activity")
];
const EDITED: readonly DockGroup[] = [
  new DockGroup("Left", ["view/teamrun.projects"], "view/teamrun.projects"),
  new DockGroup("Right", ["view/teamrun.backgroundTasks", "view/teamrun.pages", "view/git.view"], "view/teamrun.pages"),
  new DockGroup("Right", ["view/teamrun.plan", "view/teamrun.subAgents", "view/teamrun.changes"], "view/teamrun.plan"),
  new DockGroup("Bottom", ["view/teamrun.activity"], "view/teamrun.activity")
];
const SCHEMES: readonly ("light" | "dark")[] = ["light", "dark"];
const REMOVED_TITLES: readonly string[] = ["Workspaces", "Repository", "Commit", "Dashboard", "Across repositories", "Clone", "Initialize"];
const KEPT_GIT_ITEMS: readonly string[] = ["git.view", "git.history", "git.openHistory", "git.commitDocument", "git.commands", "git.openCommandLog", "git.conflicts", "git.openConflicts",
  "git.conflictDetail", "git.interactiveRebase", "git.rebasePreview", "git.accounts", "git.gravatar", "git.fetchChanges", "git.pullChanges", "git.pushChanges", "git.stashChanges",
  "git.stageAll", "git.commitChanges", "git.newBranch"];
const REMOVED_VIEWS: readonly string[] = ["git.workspaces", "git.repository", "git.commitView"];

class SavedLayoutEdit {
  public apply(node: unknown): unknown {
    if (Array.isArray(node))
      return node.map(t => this.apply(t));
    if (typeof node !== "object" || Object.isNull(node))
      return node;
    const edited: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node))
      if (key !== "recent")
        edited[key] = this.apply(value);
    const tabs = edited["tabs"];
    if (!Array.isArray(tabs))
      return edited;
    const views = tabs.map(t => SavedLayoutEdit.viewOf(t));
    if (views.includes("teamrun.projects"))
      edited["tabs"] = [...tabs, { view: REMOVED_VIEWS[0] }, { view: REMOVED_VIEWS[1] }];
    else if (views.includes("git.view"))
      edited["tabs"] = [...tabs, { view: REMOVED_VIEWS[2] }];
    else if (views.includes("teamrun.plan"))
      edited["tabs"] = [...tabs, { view: "teamrun.changes" }];
    else if (views.includes("teamrun.activity"))
      edited["tabs"] = tabs.filter(t => SavedLayoutEdit.viewOf(t) !== "teamrun.changes");
    return edited;
  }

  public static payloadOf(read: unknown): unknown {
    return typeof read === "object" && !Object.isNull(read) && "payload" in read ? read.payload : null;
  }

  public static activeOf(node: unknown, view: string): unknown {
    if (Array.isArray(node))
      return node.map(t => SavedLayoutEdit.activeOf(t, view)).find(t => !Object.isNull(t)) ?? null;
    if (typeof node !== "object" || Object.isNull(node))
      return null;
    if ("tabs" in node && Array.isArray(node.tabs) && node.tabs.some(t => SavedLayoutEdit.viewOf(t) === view))
      return "active" in node && typeof node.active === "number" ? SavedLayoutEdit.viewOf(node.tabs[node.active]) : null;
    return SavedLayoutEdit.activeOf(Object.values(node), view);
  }

  private static viewOf(tab: unknown): unknown {
    return typeof tab === "object" && !Object.isNull(tab) && "view" in tab ? tab.view : null;
  }
}

async function searchItemsAsync(page: Page, text: string): Promise<readonly string[]> {
  await page.keyboard.press("ControlOrMeta+Shift+KeyP");
  const search = page.getByRole("combobox", { name: /^Search / });
  await expect(search).toBeFocused();
  await page.keyboard.press("ControlOrMeta+KeyA");
  await page.keyboard.type(text);
  await expect(search).toHaveValue(text);
  await expect(page.locator("nol-quick-input")).toHaveAttribute("data-searching", "false");
  const items = await page.getByRole("option").evaluateAll(options => options.map(t => t.getAttribute("data-item") ?? String.empty));
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  return items;
}

async function viewMenuAsync(app: TeamRunApp, page: Page): Promise<readonly string[]> {
  const bar = page.locator("nol-menu-bar button[data-place='desktop.view']");
  if (await bar.isVisible()) {
    await bar.click();
    const rows = page.locator(".nol-place-menu-item, .nol-place-menu-submenu");
    await expect(rows.first()).toBeVisible();
    const labels = (await rows.allTextContents()).map(t => t.trim());
    await page.keyboard.press("Escape");
    return labels;
  }
  return app.electronApp.evaluate(({ Menu }) => {
    const labels: string[] = [];
    const read = (menu: ReturnType<typeof Menu.getApplicationMenu> | undefined): void => {
      for (const item of menu?.items ?? []) {
        labels.push(item.label);
        read(item.submenu);
      }
    };
    read(Menu.getApplicationMenu()?.items.find(t => t.label === "View" || t.label === "&View")?.submenu);
    return labels;
  });
}

interface IRowPlace {
  readonly rowLeft: number;
  readonly rowRight: number;
  readonly overflowLeft: number | null;
  readonly backgroundRight: number;
  readonly pagesLeft: number;
  readonly pagesRight: number;
  readonly pagesWidth: number;
  readonly gitRight: number;
  readonly scrolls: boolean;
}

async function rightRowAsync(page: Page): Promise<IRowPlace> {
  return page.locator("nol-tab-group[data-side='Right']").filter({ has: page.locator("nol-tab[data-tab-key='view/teamrun.pages']") }).evaluate(group => {
    const row = group.querySelector(".nol-tab-group-scroller")?.getBoundingClientRect();
    const overflow = group.querySelector("button[aria-label='Show all tabs']");
    const tab = (key: string): Element | null => group.querySelector(`nol-tab[data-tab-key='${key}']`);
    const background = tab("view/teamrun.backgroundTasks");
    const pages = tab("view/teamrun.pages");
    const git = tab("view/git.view");
    if (Object.isUndefined(row) || Object.isNull(background) || Object.isNull(pages) || Object.isNull(git))
      throw new Error("The right dock's upper tab row, Background tasks, Pages or Git isn't there.");
    const box = pages.getBoundingClientRect();
    const scroller = group.querySelector(".nol-tab-group-scroller");
    return {
      rowLeft: row.left,
      rowRight: row.right,
      overflowLeft: Object.isNull(overflow) || getComputedStyle(overflow).visibility === "hidden" ? null : overflow.getBoundingClientRect().left,
      backgroundRight: background.getBoundingClientRect().right,
      pagesLeft: box.left,
      pagesRight: box.right,
      pagesWidth: box.width,
      gitRight: git.getBoundingClientRect().right,
      scrolls: !Object.isNull(scroller) && scroller.scrollWidth > scroller.clientWidth
    };
  });
}

async function placesAsync(page: Page): Promise<readonly IGroupPlace[]> {
  return page.locator("nol-tab-group[data-side]").evaluateAll(groups => groups.map(group => {
    const tabs = [...group.querySelectorAll("nol-tab")];
    const box = group.getBoundingClientRect();
    return {
      side: group.getAttribute("data-side"),
      tabs: tabs.map(t => t.getAttribute("data-tab-key")),
      shown: tabs.find(t => t.getAttribute("aria-selected") === "true")?.getAttribute("data-tab-key") ?? null,
      left: box.left,
      top: box.top,
      right: box.right,
      bottom: box.bottom
    };
  }));
}

function namesOf(places: readonly IGroupPlace[]): readonly DockGroup[] {
  return places.map(t => new DockGroup(t.side, t.tabs, t.shown)).sort((a, b) => EXPECTED.findIndex(t => t.tabs[0] === a.tabs[0]) - EXPECTED.findIndex(t => t.tabs[0] === b.tabs[0]));
}

function groupOf(places: readonly IGroupPlace[], key: string): IGroupPlace {
  const found = places.find(t => t.tabs.includes(key));
  if (Object.isUndefined(found))
    throw new Error(`No dock group holds ${key}.`);
  return found;
}

async function dragAsync(page: Page, key: string, after: string): Promise<void> {
  const from = await page.locator(`nol-tab[data-tab-key='${key}']`).boundingBox();
  const to = await page.locator(`nol-tab[data-tab-key='${after}']`).boundingBox();
  if (Object.isNull(from) || Object.isNull(to))
    throw new Error(`${key} or ${after} isn't shown.`);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 3 });
  await page.mouse.move(to.x + to.width - 4, to.y + to.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator(`nol-tab[data-tab-key='${key}']`)).toBeFocused();
}

async function startEditedAsync(app: TeamRunApp): Promise<Page> {
  const page = await app.startAsync();
  await expect.poll(async () => namesOf(await placesAsync(page)), TeamRunApp.pollOf(30_000)).toEqual(EXPECTED);
  await TeamRunApp.showTabAsync(page, "Pages");
  await expect.poll(async () => SavedLayoutEdit.activeOf(SavedLayoutEdit.payloadOf(await page.evaluate(() => window.desktop.readLayout())), "teamrun.pages"),
    { message: "the window saved its layout with Pages shown", ...TeamRunApp.pollOf(30_000) }).toBe("teamrun.pages");
  const edited = new SavedLayoutEdit().apply(SavedLayoutEdit.payloadOf(await page.evaluate(() => window.desktop.readLayout())));
  await page.evaluate(t => window.desktop.writeLayout(t), edited);
  expect(JSON.stringify(SavedLayoutEdit.payloadOf(await page.evaluate(() => window.desktop.readLayout())))).toBe(JSON.stringify(edited));
  await page.reload();
  await expect.poll(async () => namesOf(await placesAsync(page)), { message: "the reloaded window shows the written layout, so its own saves keep it", ...TeamRunApp.pollOf(30_000) }).toEqual(EDITED);
  return page;
}

async function restartAsync(app: TeamRunApp): Promise<Page> {
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  return app.startAsync();
}

test("a fresh install opens Explorer alone on the left, Background tasks, Pages and Git above Plans and Sub-agents on the right, and Activity and Changes along the bottom under both, each group showing its first tab, and Reset the layout returns to it after a view moves group, another tab shows and the dock is resized", async ({ app }, testInfo) => {
  const page = await app.startAsync();
  await expect(page.locator("nol-tab[data-tab-key='view/teamrun.projects']")).toBeVisible({ timeout: 60_000 });

  await expect.poll(async () => namesOf(await placesAsync(page)), TeamRunApp.pollOf(30_000)).toEqual(EXPECTED);
  const fresh = await placesAsync(page);
  const [width, height] = await page.evaluate(() => [innerWidth, innerHeight]);
  const explorer = groupOf(fresh, "view/teamrun.projects");
  const upper = groupOf(fresh, "view/teamrun.backgroundTasks");
  const lower = groupOf(fresh, "view/teamrun.plan");
  const bottom = groupOf(fresh, "view/teamrun.activity");
  expect([explorer.left < width / 4, upper.right > width * 3 / 4, upper.left > explorer.right, upper.bottom <= lower.top, upper.left === lower.left, upper.right === lower.right,
    bottom.top > height / 2, bottom.top >= explorer.bottom, bottom.top >= lower.bottom, bottom.left < explorer.right, bottom.right > upper.left])
    .toEqual([true, true, true, true, true, true, true, true, true, true, true]);
  const row = await rightRowAsync(page);
  const end = row.overflowLeft ?? row.rowRight;
  expect([row.pagesLeft >= row.rowLeft && row.pagesRight <= end, row.gitRight <= end || (!Object.isNull(row.overflowLeft) && row.scrolls)],
    `at ${String(width)}×${String(height)} Pages' tab shows whole exactly when it fits after Background tasks, and Git shows whole or, past the row's end, is reached by scrolling the row or through Show all tabs`)
    .toEqual([row.backgroundRight + row.pagesWidth <= end, true]);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await testInfo.attach(`fresh-install-${scheme}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.emulateMedia({ colorScheme: null });

  await TeamRunApp.showTabAsync(page, "Pages");
  await dragAsync(page, "view/teamrun.changes", "view/teamrun.plan");
  const sash = await page.getByRole("separator", { name: "Resize the right dock" }).boundingBox();
  if (Object.isNull(sash))
    throw new Error("The right dock's separator isn't shown.");
  await page.mouse.move(sash.x + sash.width / 2, sash.y + sash.height / 2);
  await page.mouse.down();
  await page.mouse.move(sash.x + sash.width / 2 - 48, sash.y + sash.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => {
    const moved = await placesAsync(page);
    return [groupOf(moved, "view/teamrun.pages").shown, groupOf(moved, "view/teamrun.changes").side, groupOf(moved, "view/teamrun.changes").tabs, groupOf(moved, "view/teamrun.changes").shown,
      groupOf(moved, "view/teamrun.activity").tabs, Math.abs(lower.left - groupOf(moved, "view/teamrun.plan").left - 48) <= 1];
  }, TeamRunApp.pollOf(30_000)).toEqual(["view/teamrun.pages", "Right", ["view/teamrun.plan", "view/teamrun.changes", "view/teamrun.subAgents"], "view/teamrun.changes", ["view/teamrun.activity"], true]);
  await page.keyboard.press("ControlOrMeta+Shift+KeyP");
  const search = page.getByRole("combobox", { name: /^Search / });
  await expect(search).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type("Reset the layout");
  await expect(page.getByRole("option").first()).toHaveAttribute("data-item", "desktop.commands/desktop.resetLayout");
  await page.keyboard.press("Enter");

  await expect.poll(() => placesAsync(page), TeamRunApp.pollOf(30_000)).toEqual(fresh);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await testInfo.attach(`reset-layout-${scheme}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.emulateMedia({ colorScheme: null });
  expect(app.unexpectedFailures).toEqual([]);
});

test("Search and the View menu offer Git's view and History, and none of Workspaces, Repository, the Commit view, the Dashboard, Across repositories, Clone or Initialize", async ({ app }) => {
  const page = await app.startAsync();
  await expect(page.locator("nol-tab[data-tab-key='view/git.view']")).toBeAttached({ timeout: 60_000 });

  const history = await searchItemsAsync(page, "History");
  expect(history.some(t => t.endsWith("/git.openHistory")), `Search for History lists Git's History: ${history.join(", ")}`).toBe(true);
  const found: string[] = [];
  for (const text of REMOVED_TITLES)
    found.push(...(await searchItemsAsync(page, text)).filter(t => !KEPT_GIT_ITEMS.some(u => t.endsWith(`/${u}`)) && t.includes("/git.")));
  expect(found).toEqual([]);

  const menu = await viewMenuAsync(app, page);
  expect([menu.length > 0, menu.filter(t => REMOVED_TITLES.some(u => t.includes(u)))]).toEqual([true, []]);
  expect(app.unexpectedFailures).toEqual([]);
});

test("a layout saved with Git's Workspaces, Repository and Commit view tabs opens without them, keeping the rest of what was saved", async ({ app }) => {
  await startEditedAsync(app);

  const restarted = await restartAsync(app);

  await expect.poll(async () => namesOf(await placesAsync(restarted)), TeamRunApp.pollOf(30_000)).toEqual(EDITED);
  await expect(restarted.locator("nol-tab[data-tab-key='view/git.workspaces'], nol-tab[data-tab-key='view/git.repository'], nol-tab[data-tab-key='view/git.commitView']")).toHaveCount(0);
  expect(app.unexpectedFailures).toEqual([]);
});

test("a layout change after a saved layout is written keeps the written places through a restart", async ({ app }) => {
  const page = await startEditedAsync(app);
  await TeamRunApp.showTabAsync(page, "Background tasks");

  const restarted = await restartAsync(app);

  await expect.poll(async () => namesOf(await placesAsync(restarted)), TeamRunApp.pollOf(30_000)).toEqual([
    EDITED[0],
    new DockGroup("Right", ["view/teamrun.backgroundTasks", "view/teamrun.pages", "view/git.view"], "view/teamrun.backgroundTasks"),
    EDITED[2],
    EDITED[3]
  ]);
  expect(app.unexpectedFailures).toEqual([]);
});
