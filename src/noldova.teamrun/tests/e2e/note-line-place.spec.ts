/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, type Page, expect } from "playwright/test";

import { ChatDocks } from "./fixtures/chat-docks.ts";
import { CodexDouble } from "./fixtures/codex-double.ts";
import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsTeam } from "./fixtures/docs-team.ts";
import { ElementBox } from "./fixtures/element-box.ts";
import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";
import { WindowSize } from "./fixtures/window-size.ts";

class NoteLinePlace {
  public static readonly OLDER: string = "The price page needs your words.";
  public static readonly NEWER: string = "Which logo should the docs site use?";
  public static readonly LARGEST: number = 18;
  public static readonly SIZES: readonly number[] = [12, 13, NoteLinePlace.LARGEST];
  public static readonly ASKED: string = `${CodexDouble.FLAG_PREFIX}${NoteLinePlace.OLDER}${CodexDouble.FLAG_SEPARATOR}${NoteLinePlace.NEWER}`;
  public static readonly BESIDE: string = "beside";
  public static readonly UNDER: string = "under";
  private static readonly NARROW: WindowSize = new WindowSize(1280, 800);
  private static readonly WIDE: WindowSize = new WindowSize(1800, 900);
  private static readonly SIZE_SETTING: string = "desktop.messageSize";

  public static async expectInLineAsync(page: Page, rows: number, when: string): Promise<void> {
    for (const window of [NoteLinePlace.WIDE, NoteLinePlace.NARROW]) {
      await page.setViewportSize(window);
      const shown = `${when} in a window ${window.width}px wide`;
      await expect(() => NoteLinePlace.expectBoxStartAsync(page, window === NoteLinePlace.NARROW, shown)).toPass({ timeout: 30_000 });
      await expect(() => NoteLinePlace.expectRowsInLineAsync(page, rows, shown)).toPass({ timeout: 30_000 });
    }
  }

  public static async showWideAsync(page: Page): Promise<void> {
    await page.setViewportSize(NoteLinePlace.WIDE);
  }

  public static async showHalfAsync(page: Page): Promise<void> {
    await page.setViewportSize(NoteLinePlace.NARROW);
  }

  public static async openPanelAsync(page: Page): Promise<Locator> {
    const explorer = page.getByRole("tree", { name: "Organizations", exact: true });
    await explorer.getByRole("treeitem", { name: DocsTeam.ORGANIZATION, exact: true }).click({ button: "right", timeout: 60_000 });
    await page.getByRole("menuitem", { name: "Open organization", exact: true }).click();
    const view = page.locator("nol-teamrun-organization-view");
    await expect(view.getByRole("group", { name: DocsTeam.REVIEWER, exact: true })).toBeVisible({ timeout: 60_000 });
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await view.getByRole("button", { name: `Message ${DocsTeam.REVIEWER}`, exact: true }).click();
    const panel = view.getByRole("complementary", { name: "Messages", exact: true });
    await expect(panel.getByRole("heading", { name: DocsTeam.REVIEWER })).toBeVisible({ timeout: 60_000 });
    const box = panel.getByRole("combobox", { name: "Message", exact: true });
    await expect(box).toBeEditable({ timeout: 60_000 });
    await box.fill(NoteLinePlace.ASKED);
    await panel.getByRole("button", { name: "Send", exact: true }).click({ timeout: 60_000 });
    await expect(box).toHaveValue("");
    return panel;
  }

  public static async keepNewestAsync(chat: Locator): Promise<void> {
    const rows = chat.locator("nol-teamrun-person-flags .row");
    await chat.getByRole("button", { name: "1 more", exact: true }).click();
    await expect(rows).toHaveCount(2);
    await rows.first().getByRole("button", { name: "Done", exact: true }).click();
    await expect(chat.locator("nol-teamrun-person-flags .line")).toHaveText([NoteLinePlace.NEWER]);
  }

  public static async expectButtonsAsync(chat: Locator, expected: string | null, when: string): Promise<void> {
    const notes = chat.locator("nol-teamrun-person-flags .note");
    await expect(notes.first()).toBeVisible();
    await expect(async () => {
      for (const note of await notes.all()) {
        const placed = await NoteLinePlace.placedOfAsync(note);
        expect(placed, `the buttons of a note, ${when}`).toBe(await NoteLinePlace.fittingOfAsync(note));
        if (!Object.isNull(expected))
          expect(placed, `the buttons of a note, ${when}`).toBe(expected);
        if (placed === NoteLinePlace.UNDER)
          ElementBox.expectAt((await ElementBox.ofAsync(note.locator(".label").first())).left, (await ElementBox.ofAsync(note.locator(".line"))).left,
            `the first button's label under a note's text, ${when}`);
      }
    }).toPass({ timeout: 30_000 });
  }

  public static async expectWithinAsync(chat: Locator, when: string): Promise<void> {
    const edge = chat.locator("nol-teamrun-person-flags .flags");
    const buttons = chat.locator("nol-teamrun-person-flags .actions button");
    await expect(async () => {
      const { right } = await ElementBox.ofAsync(edge);
      for (const button of await buttons.all())
        expect((await ElementBox.ofAsync(button)).right, `the right edge of a note's button, ${when}`).toBeLessThanOrEqual(right + ElementBox.TOLERANCE_REM);
    }).toPass({ timeout: 30_000 });
  }

  public static async chooseSizeAsync(page: Page, size: number): Promise<void> {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search settings", exact: true }).fill(NoteLinePlace.SIZE_SETTING);
    const field = page.locator("nol-setting-row").filter({ hasText: "Message text size" }).locator("input");
    await field.fill(String(size));
    await field.blur();
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--nol-text-message")), TeamRunApp.pollOf())
      .toBe(`${size}px`);
    await page.getByRole("tree").locator(".nol-teamrun-conversation-row[aria-selected='true'] .nol-teamrun-conversation-title").click();
  }

  private static async expectBoxStartAsync(page: Page, isNarrow: boolean, when: string): Promise<void> {
    const reply = page.locator("nol-teamrun-history-message").filter({ has: page.locator(".activity-line .running-dot") });
    const start = (await ElementBox.ofAsync(reply.locator(isNarrow ? ".nol-message-avatar" : ".nol-message-content"))).left;
    ElementBox.expectAt((await ElementBox.ofAsync(page.locator(".nol-teamrun-composer-card"))).left, start,
      `the message box's start at the ${isNarrow ? "avatars" : "text"}, ${when}`);
  }

  private static async expectRowsInLineAsync(page: Page, rows: number, when: string): Promise<void> {
    const reply = page.locator("nol-teamrun-history-message").filter({ has: page.locator(".activity-line .running-dot") });
    const notes = page.locator("nol-teamrun-person-flags .row");
    await expect(notes).toHaveCount(rows);
    const edge = (await ElementBox.ofAsync(reply.locator(".nol-message-content"))).left;
    const middles = new Set<number>();
    for (const note of await notes.all()) {
      const dot = await ElementBox.ofAsync(note.locator(".dot"));
      ElementBox.expectAt((await ElementBox.ofAsync(note.locator("nol-teamrun-teammate-status"))).left, edge, `the start of a note's dot, ${when}`);
      expect((await ElementBox.ofAsync(note.locator(".line"))).left, `a note's text after its dot, ${when}`).toBeGreaterThan(dot.right);
      middles.add(Math.round(await NoteLinePlace.middleOfAsync(note.locator(".dot")) * 100));
    }
    expect(middles.size, `the notes' dots in one column, ${when}`).toBe(1);
  }

  private static async placedOfAsync(note: Locator): Promise<string> {
    const line = await ElementBox.ofAsync(note.locator(".line"));
    const actions = await ElementBox.ofAsync(note.locator(".actions"));
    return actions.top < line.bottom - ElementBox.TOLERANCE_REM ? NoteLinePlace.BESIDE : NoteLinePlace.UNDER;
  }

  private static async fittingOfAsync(note: Locator): Promise<string> {
    const isFitting = await note.evaluate(element => {
      const [line, actions] = [...element.children];
      if (!line || !actions)
        throw new Error("A note has no text or no buttons.");
      const text = document.createRange();
      text.selectNodeContents(line);
      const gap = Number.parseFloat(getComputedStyle(element).columnGap) + Number.parseFloat(getComputedStyle(actions).marginInlineStart);
      const needed = text.getBoundingClientRect().width + gap + actions.getBoundingClientRect().width;
      return needed <= element.getBoundingClientRect().width;
    });
    return isFitting ? NoteLinePlace.BESIDE : NoteLinePlace.UNDER;
  }

  private static async middleOfAsync(dot: Locator): Promise<number> {
    const box = await ElementBox.ofAsync(dot);
    return (box.left + box.right) / 2;
  }
}

test("a note's blue dot stands at a running reply's text edge with its text after it, at each message text size, with one note and several", async ({ app }) => {
  const page = await app.openChatAsync();
  await app.sendAsync(NoteLinePlace.ASKED);
  const notes = page.locator("nol-teamrun-person-flags");
  const more = notes.getByRole("button", { name: "1 more", exact: true });
  await expect(notes.locator(".line")).toHaveText([NoteLinePlace.NEWER], { timeout: 60_000 });
  await expect(page.locator("nol-teamrun-history-message .activity-line .running-dot")).toBeVisible({ timeout: 60_000 });

  for (const size of NoteLinePlace.SIZES) {
    await NoteLinePlace.chooseSizeAsync(page, size);
    await expect(more).toBeVisible({ timeout: 60_000 });
    await NoteLinePlace.expectInLineAsync(page, 1, `folded at ${size}px`);
    await more.click();
    await NoteLinePlace.expectInLineAsync(page, 2, `open at ${size}px`);
    await notes.getByRole("button", { name: "Show less", exact: true }).click();
    await expect(more).toBeVisible();
  }

  await notes.getByRole("button", { name: "Done", exact: true }).click();
  await expect(notes.locator(".line")).toHaveText([NoteLinePlace.OLDER]);
  await expect(more).toBeHidden();
  await NoteLinePlace.expectInLineAsync(page, 1, "with one note");
  expect(app.unexpectedFailures).toEqual([]);
  await ChatDocks.quitAsync(app, [], true);
});

test("a note's buttons stand under it when it doesn't fit beside them, in a wide, a half-width and a side-panel chat, with several notes and one",
  async ({ app }) => {
    const scene = new DocsScene();
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    const chat = (await DocsTeam.seedAsync(app, page, scene)).panel;
    await app.sendAsync(NoteLinePlace.ASKED);
    await expect(chat.getByRole("button", { name: "1 more", exact: true })).toBeVisible({ timeout: 60_000 });

    await NoteLinePlace.showWideAsync(page);
    await NoteLinePlace.expectButtonsAsync(chat, NoteLinePlace.BESIDE, "one of several in a wide chat");
    await NoteLinePlace.showHalfAsync(page);
    await NoteLinePlace.expectButtonsAsync(chat, NoteLinePlace.UNDER, "one of several in a half-width chat");
    await NoteLinePlace.keepNewestAsync(chat);
    await NoteLinePlace.expectButtonsAsync(chat, null, "the only one in a half-width chat");
    await NoteLinePlace.showWideAsync(page);
    await NoteLinePlace.expectButtonsAsync(chat, NoteLinePlace.BESIDE, "the only one in a wide chat");

    const panel = await NoteLinePlace.openPanelAsync(page);
    await expect(panel.getByRole("button", { name: "1 more", exact: true })).toBeVisible({ timeout: 60_000 });
    await NoteLinePlace.expectButtonsAsync(panel, NoteLinePlace.UNDER, "one of several in the side panel");
    await NoteLinePlace.keepNewestAsync(panel);
    await NoteLinePlace.expectButtonsAsync(panel, NoteLinePlace.UNDER, "the only one in the side panel");
    expect(app.unexpectedFailures).toEqual([]);
    await ChatDocks.quitAsync(app, [], true);
  });

test("a note's buttons stay within a side-panel chat at the largest message text size, with several notes, folded and open", async ({ app }) => {
  const scene = new DocsScene();
  const page = await app.openChatAsync(scene.variablesIn(app.work));
  await NoteLinePlace.chooseSizeAsync(page, NoteLinePlace.LARGEST);
  await DocsTeam.seedAsync(app, page, scene);

  const panel = await NoteLinePlace.openPanelAsync(page);
  const more = panel.getByRole("button", { name: "1 more", exact: true });
  await expect(more).toBeVisible({ timeout: 60_000 });
  await NoteLinePlace.expectWithinAsync(panel, "folded");
  await more.click();
  await expect(panel.getByRole("button", { name: "Show less", exact: true })).toBeVisible();
  await NoteLinePlace.expectWithinAsync(panel, "open");
  expect(app.unexpectedFailures).toEqual([]);
  await ChatDocks.quitAsync(app, [], true);
});
