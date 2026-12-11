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
  new DockGroup("Left", ["view/teamrun.projects", "view/git.view"], "view/teamrun.projects"),
  new DockGroup("Right", ["view/teamrun.backgroundTasks", "view/teamrun.pages", "view/teamrun.chatChanges"], "view/teamrun.backgroundTasks"),
  new DockGroup("Right", ["view/teamrun.plan", "view/teamrun.subAgents"], "view/teamrun.plan"),
  new DockGroup("Bottom", ["view/teamrun.activity", "view/teamrun.changes"], "view/teamrun.activity")
];
const FRESH: readonly DockGroup[] = EXPECTED.filter(t => t.side !== "Bottom");
const BOTTOM_STRIP: readonly string[] = ["view/teamrun.activity", "view/teamrun.changes"];
const EDITED: readonly DockGroup[] = [
  new DockGroup("Left", ["view/teamrun.projects", "view/git.view"], "view/teamrun.projects"),
  new DockGroup("Right", ["view/teamrun.backgroundTasks", "view/teamrun.pages", "view/teamrun.chatChanges"], "view/teamrun.pages"),
  new DockGroup("Right", ["view/teamrun.plan", "view/teamrun.subAgents", "view/teamrun.changes"], "view/teamrun.plan")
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
    if (!Object.isObject(node))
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
      edited["tabs"] = [...tabs, ...REMOVED_VIEWS.map(t => ({ view: t }))];
    else if (views.includes("teamrun.plan"))
      edited["tabs"] = [...tabs, { view: "teamrun.changes" }];
    else if (views.includes("teamrun.activity"))
      edited["tabs"] = tabs.filter(t => SavedLayoutEdit.viewOf(t) !== "teamrun.changes");
    return edited;
  }

  public static payloadOf(read: unknown): unknown {
    return Object.isObject(read) && "payload" in read ? read.payload : null;
  }

  public static activeOf(node: unknown, view: string): unknown {
    if (Array.isArray(node))
      return node.map(t => SavedLayoutEdit.activeOf(t, view)).find(t => !Object.isNull(t)) ?? null;
    if (!Object.isObject(node))
      return null;
    if ("tabs" in node && Array.isArray(node.tabs) && node.tabs.some(t => SavedLayoutEdit.viewOf(t) === view))
      return "active" in node && Object.isNumber(node.active) ? SavedLayoutEdit.viewOf(node.tabs[node.active]) : null;
    return SavedLayoutEdit.activeOf(Object.values(node), view);
  }

  private static viewOf(tab: unknown): unknown {
    return Object.isObject(tab) && "view" in tab ? tab.view : null;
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
  readonly firstRight: number;
  readonly secondLeft: number;
  readonly secondRight: number;
  readonly secondWidth: number;
}

interface IStripPlace {
  readonly views: readonly (string | null)[];
  readonly top: number;
  readonly bottom: number;
}

interface IViewportSize {
  readonly width: number;
  readonly height: number;
}

class DockRows {
  private readonly page: Page;

  public constructor(page: Page) {
    this.page = page;
  }

  public async expectSecondTabWholeWhenItFitsAsync(first: string, second: string, row: string): Promise<void> {
    const place = await this.rowAsync(first, second);
    const end = place.overflowLeft ?? place.rowRight;
    expect(place.secondLeft >= place.rowLeft && place.secondRight <= end, `${row} shows ${second} whole exactly when it fits after ${first}`)
      .toBe(place.firstRight + place.secondWidth <= end);
  }

  public async bottomStripAsync(): Promise<IStripPlace | null> {
    const strip = this.page.locator("nol-dock[data-side='Bottom'] .nol-dock-strip");
    if (await strip.count() === 0)
      return null;
    return strip.evaluate((element): IStripPlace => {
      const box = element.getBoundingClientRect();
      return { views: [...element.querySelectorAll(".nol-dock-strip-view")].map(t => t.getAttribute("data-view")), top: box.top, bottom: box.bottom };
    });
  }

  private async rowAsync(first: string, second: string): Promise<IRowPlace> {
    return this.page.locator("nol-tab-group").filter({ has: this.page.locator(`nol-tab[data-tab-key='${second}']`) }).evaluate((group, keys): IRowPlace => {
      const row = group.querySelector(".nol-tab-group-scroller")?.getBoundingClientRect();
      const overflow = group.querySelector("button[aria-label='Show all tabs']");
      const leading = group.querySelector(`nol-tab[data-tab-key='${keys[0] ?? String.empty}']`);
      const trailing = group.querySelector(`nol-tab[data-tab-key='${keys[1] ?? String.empty}']`);
      if (Object.isUndefined(row) || Object.isNull(leading) || Object.isNull(trailing))
        throw new Error(`The tab row of ${keys.join(" and ")} isn't there.`);
      const box = trailing.getBoundingClientRect();
      return {
        rowLeft: row.left,
        rowRight: row.right,
        overflowLeft: Object.isNull(overflow) || getComputedStyle(overflow).visibility === "hidden" ? null : overflow.getBoundingClientRect().left,
        firstRight: leading.getBoundingClientRect().right,
        secondLeft: box.left,
        secondRight: box.right,
        secondWidth: box.width
      };
    }, [first, second]);
  }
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
  return places
    .map(t => new DockGroup(t.side, t.tabs, t.shown))
    .sort((a, b) => EXPECTED.findIndex(t => t.tabs[0] === a.tabs[0]) - EXPECTED.findIndex(t => t.tabs[0] === b.tabs[0]));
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

async function quitAsync(app: TeamRunApp): Promise<void> {
  const runtime = app.runtimeProcesses();
  expect(app.quit()).toContain("\"outcome\":\"Quit\"");
  expect(await app.waitForExitAsync()).toBe(0);
  await expect.poll(() => TeamRunApp.aliveOf(runtime).map(t => `${t.name} (${t.pid})`), TeamRunApp.pollOf(30_000)).toEqual([]);
}

test("a fresh install opens Explorer and Git on the left, Background tasks, Pages and Changes above Plans and Sub-agents on the right, and Activity and Edited files in the bottom dock collapsed to its strip, each group showing its first tab, and Reset the layout returns to it after a view moves group, the bottom dock opens and the right dock is resized", async ({ app }, testInfo) => {
  const page = await app.startAsync();
  await expect(page.locator("nol-tab[data-tab-key='view/teamrun.projects']")).toBeVisible({ timeout: 60_000 });

  await expect.poll(async () => namesOf(await placesAsync(page)), TeamRunApp.pollOf(30_000)).toEqual(FRESH);
  const fresh = await placesAsync(page);
  const rows = new DockRows(page);
  const strip = await rows.bottomStripAsync();
  const { width, height } = await page.evaluate((): IViewportSize => ({ width: innerWidth, height: innerHeight }));
  const explorer = groupOf(fresh, "view/teamrun.projects");
  const upper = groupOf(fresh, "view/teamrun.backgroundTasks");
  const lower = groupOf(fresh, "view/teamrun.plan");
  expect(strip?.views).toEqual(BOTTOM_STRIP);
  expect([explorer.left < width / 4, upper.right > width * 3 / 4, upper.left > explorer.right, upper.bottom <= lower.top, upper.left === lower.left, upper.right === lower.right,
    (strip?.top ?? 0) > height / 2, (strip?.top ?? 0) >= explorer.bottom, (strip?.top ?? 0) >= lower.bottom, (strip?.bottom ?? 0) <= height])
    .toEqual([true, true, true, true, true, true, true, true, true, true]);
  await rows.expectSecondTabWholeWhenItFitsAsync("view/teamrun.projects", "view/git.view", `at ${String(width)}×${String(height)} the left dock's row`);
  await rows
    .expectSecondTabWholeWhenItFitsAsync("view/teamrun.backgroundTasks", "view/teamrun.pages", `at ${String(width)}×${String(height)} the right dock's upper row`);
  for (const scheme of SCHEMES) {
    await page.emulateMedia({ colorScheme: scheme });
    await testInfo.attach(`fresh-install-${scheme}.png`, { body: await page.screenshot(), contentType: "image/png" });
  }
  await page.emulateMedia({ colorScheme: null });

  await TeamRunApp.showTabAsync(page, "Pages");
  await dragAsync(page, "view/git.view", "view/teamrun.plan");
  await page.locator("nol-dock[data-side='Bottom'] .nol-dock-strip-view[data-view='view/teamrun.changes']").click();
  const sash = await page.getByRole("separator", { name: "Resize the right dock" }).boundingBox();
  if (Object.isNull(sash))
    throw new Error("The right dock's separator isn't shown.");
  await page.mouse.move(sash.x + sash.width / 2, sash.y + sash.height / 2);
  await page.mouse.down();
  await page.mouse.move(sash.x + sash.width / 2 - 48, sash.y + sash.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => {
    const moved = await placesAsync(page);
    return [groupOf(moved, "view/teamrun.pages").shown, groupOf(moved, "view/git.view").side, groupOf(moved, "view/git.view").tabs, groupOf(moved, "view/teamrun.projects").tabs,
      groupOf(moved, "view/teamrun.changes").side, groupOf(moved, "view/teamrun.changes").shown, Math.abs(lower.left - groupOf(moved, "view/teamrun.plan").left - 48) <= 1];
  }, TeamRunApp.pollOf(30_000)).toEqual(["view/teamrun.pages", "Right", ["view/teamrun.plan", "view/git.view", "view/teamrun.subAgents"], ["view/teamrun.projects"], "Bottom",
    "view/teamrun.changes", true]);
  await page.keyboard.press("ControlOrMeta+Shift+KeyP");
  const search = page.getByRole("combobox", { name: /^Search / });
  await expect(search).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type("Reset the layout");
  await expect(page.getByRole("option").first()).toHaveAttribute("data-item", "desktop.commands/desktop.resetLayout");
  await page.keyboard.press("Enter");

  await expect.poll(() => placesAsync(page), TeamRunApp.pollOf(30_000)).toEqual(fresh);
  expect(await rows.bottomStripAsync()).toEqual(strip);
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
  const page = await app.startAsync();
  await expect.poll(async () => namesOf(await placesAsync(page)), TeamRunApp.pollOf(30_000)).toEqual(FRESH);
  await TeamRunApp.showTabAsync(page, "Pages");
  await expect.poll(async () => SavedLayoutEdit.activeOf(SavedLayoutEdit.payloadOf(await page.evaluate(() => window.desktop.readLayout())), "teamrun.pages"),
    { message: "the window saved its layout with Pages shown", ...TeamRunApp.pollOf(30_000) }).toBe("teamrun.pages");
  await quitAsync(app);
  const edited = app.editStoredLayout(t => new SavedLayoutEdit().apply(t));
  expect(JSON.stringify(edited)).toContain("\"git.commitView\"");

  const restarted = await app.startAsync();

  await expect.poll(async () => namesOf(await placesAsync(restarted)), TeamRunApp.pollOf(30_000)).toEqual(EDITED);
  await expect(restarted.locator("nol-tab[data-tab-key='view/git.workspaces'], nol-tab[data-tab-key='view/git.repository'], nol-tab[data-tab-key='view/git.commitView']"))
    .toHaveCount(0);
  expect(app.unexpectedFailures).toEqual([]);
});
