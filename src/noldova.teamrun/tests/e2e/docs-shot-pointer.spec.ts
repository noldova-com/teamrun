/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, type Page, expect } from "playwright/test";

import { DocsScene } from "./fixtures/docs-scene.ts";
import { DocsShot } from "./fixtures/docs-shot.ts";
import { DocsTool } from "./fixtures/docs-tool.ts";
import { HeldPage } from "./fixtures/held-page.ts";
import type { IPointerPoint } from "./fixtures/i-pointer-point.ts";
import { PointerPlace } from "./fixtures/pointer-place.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";
import type { IWebViewElement } from "./interfaces/i-web-view-element.ts";

const AFTER_SHOT: string = "9:17 PM";

async function hoverOfAsync(page: Page, point: IPointerPoint): Promise<string> {
  return page.evaluate(({ x, y }) => {
    const under = document.elementFromPoint(x, y);
    const hovered = [...document.querySelectorAll(":hover")].at(-1);
    const name = under === null ? "nothing" : under.tagName;
    return hovered === under ? `${name}, hovered` : `${name}, while ${hovered === undefined ? "nothing" : hovered.tagName} is hovered`;
  }, point);
}

async function centreOfAsync(target: Locator): Promise<IPointerPoint> {
  const box = await target.boundingBox();
  if (Object.isNull(box))
    throw new Error("The element the pointer goes to isn't drawn.");
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

async function hoversOfShotAsync(page: Page, target: Locator, point: IPointerPoint): Promise<readonly string[]> {
  const hovers: string[] = [];
  await DocsShot.takeAsync(page, "pointer-check", target, async () => {
    hovers.push(await hoverOfAsync(page, point));
  });
  hovers.push(await hoverOfAsync(page, point));
  return hovers;
}

test("a docs shot leaves the pointer where the spec put it, away from any element or on the one it hovers, in light and dark, also after the window reloads",
  async ({ app }) => {
    const page = await app.openChatAsync();
    const row = page.locator("nol-window-row").first();
    const member = page.locator("nol-teamrun-conversation-members .nol-teamrun-member").first();
    await expect(member).toBeVisible({ timeout: 60_000 });
    const corner: IPointerPoint = { x: 1, y: 1 };
    const places = new Map<string, IPointerPoint>([["the window row's corner", corner], ["the members bar's teammate", await centreOfAsync(member)]]);
    for (const [name, point] of places) {
      await page.mouse.move(point.x, point.y);
      const hover = await hoverOfAsync(page, point);
      const hovers = await hoversOfShotAsync(page, row, point);

      expect(hover, `the pointer on ${name} before the shot`).toMatch(/, hovered$/u);
      expect([await PointerPlace.readAsync(page), hovers], `the pointer on ${name} before the light shot, before the dark one and after both`)
        .toEqual([point, [hover, hover, hover]]);
    }
    await page.reload();
    await expect(member).toBeVisible({ timeout: 60_000 });
    await page.mouse.move(corner.x, corner.y);
    const hover = await hoverOfAsync(page, corner);
    const hovers = await hoversOfShotAsync(page, row, corner);

    expect(hover, "the pointer on the window row's corner before a shot in the reloaded window").toMatch(/, hovered$/u);
    const reloaded = "the pointer on the window row's corner of the reloaded window";
    expect([await PointerPlace.readAsync(page), hovers], `${reloaded} before the light shot, before the dark one and after both`)
      .toEqual([corner, [hover, hover, hover]]);
    expect(app.unexpectedFailures).toEqual([]);
  });

async function afterShotAsync(page: Page): Promise<readonly [string | null, boolean]> {
  await page.evaluate(time => {
    const added = document.createElement("p");
    added.id = "after-shot";
    added.textContent = time;
    document.body.append(added);
  }, AFTER_SHOT);
  return page.evaluate((): [string | null, boolean] => {
    const added = document.getElementById("after-shot");
    added?.remove();
    return [added?.textContent ?? null, matchMedia("(prefers-color-scheme: dark)").matches];
  });
}

test("a docs shot of a whole element fails only in a look that cuts it off, and always leaves the window's texts and look as they were", async ({ app }) => {
  const page = await app.openChatAsync();
  const row = page.locator("nol-window-row").first();
  await expect(row).toBeVisible({ timeout: 60_000 });
  await page.emulateMedia({ colorScheme: null });
  const outcomes: string[] = [];
  const before = await afterShotAsync(page);
  const after: (readonly [string | null, boolean])[] = [];
  for (const cut of ["(prefers-color-scheme: light)", "(prefers-color-scheme: dark)", "print"]) {
    await page.evaluate(media => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`@media ${media} { nol-window-row { transform: translateY(-12px); } }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, cut);
    outcomes.push(await DocsShot.takeAroundAsync(page, "messages-flags-dots", row, true).then(() => "taken", (error: unknown) => String(error)));
    after.push(await afterShotAsync(page));
    await page.evaluate(() => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.slice(0, -1);
    });
  }

  expect(outcomes).toEqual([expect.stringContaining("messages-flags-dots shown whole in light"), expect.stringContaining("messages-flags-dots shown whole in dark"), "taken"]);
  expect(before[0]).toBe(AFTER_SHOT);
  expect(after, "a time written after each shot, and whether the window is dark").toEqual([before, before, before]);
  expect(app.unexpectedFailures).toEqual([]);
});

test("a shot puts the pointer back over a web view whatever its page does, as the move goes to the window and never into the view", async ({ app }) => {
  const held = await HeldPage.serveAsync();
  try {
    const ask = "Open the held page.";
    const scene = new DocsScene().tools(ask, [new DocsTool("browser_navigate", { url: `${held.origin}/` })], "It is open.");
    const page = await app.openChatAsync(scene.variablesIn(app.work));
    await app.nameLocalSitesAsync(held.origin);
    await app.submitAsync(ask);
    await expect(page.getByRole("tab", { name: HeldPage.TITLE, exact: true })).toBeVisible({ timeout: 60_000 });
    const view = page.locator("webview:visible");
    await expect(view).toHaveCount(1);
    await expect.poll(() => view.evaluate((t: IWebViewElement) => t.isLoading())).toBe(false);
    const inside = page.context().pages().find(t => t.url() === `${held.origin}/`);
    if (Object.isUndefined(inside))
      throw new Error("The web view's page isn't among the app's pages.");
    const place = await centreOfAsync(view);
    const corner: IPointerPoint = { x: 1, y: 1 };
    const placesAsync = async (): Promise<readonly IPointerPoint[]> => {
      await page.locator("body").dispatchEvent("pointermove", { clientX: place.x, clientY: place.y });
      const during = await PointerPlace.keepAsync(page, async () => {
        await page.mouse.move(corner.x, corner.y);
        return PointerPlace.readAsync(page);
      });
      return [during, await PointerPlace.readAsync(page)];
    };

    const loaded = await placesAsync();
    const hitAsync = (): Promise<readonly [string | undefined, number]> =>
      page.evaluate(({ x, y }): [string | undefined, number] => [document.elementFromPoint(x, y)?.tagName, document.adoptedStyleSheets.length], place);
    const [target, sheets] = await hitAsync();
    let shielded: readonly [string | undefined, number] | null = null;
    const moveAsync = page.mouse.move.bind(page.mouse);
    page.mouse.move = async () => {
      shielded = await hitAsync();
      throw new Error("The move failed.");
    };
    try {
      await expect(PointerPlace.keepAsync(page, async () => undefined)).rejects.toThrow("The move failed.");
    }
    finally {
      page.mouse.move = moveAsync;
    }
    const restored = await hitAsync();
    const loads = held.loads;
    const holding = inside.evaluate(hold => {
      const request = new XMLHttpRequest();
      request.open("GET", hold, false);
      request.send();
    }, HeldPage.HOLD_PATH).catch((error: unknown) => error);
    await expect.poll(() => held.isHeld).toBe(true);
    await view.evaluate((t: IWebViewElement) => t.reload());
    await expect.poll(() => held.loads).toBe(loads + 1);
    const replaced = await placesAsync();
    held.release();
    await holding;
    await expect.poll(() => view.evaluate((t: IWebViewElement) => t.isLoading())).toBe(false);
    await inside.evaluate(hold => {
      location.assign(hold);
    }, HeldPage.HOLD_PATH);
    await expect.poll(() => held.isHeld).toBe(true);
    const unanswered = await placesAsync();
    await view.evaluate(t => t.remove());
    const gone = await placesAsync();

    expect([target, shielded, restored], "what is under the pointer, and how many sheets the window has, before, during and after a move that fails")
      .toEqual(["WEBVIEW", [expect.not.stringMatching("WEBVIEW"), sheets + 1], ["WEBVIEW", sheets]]);
    const back = [corner, place];
    expect({ loaded, replaced, unanswered, gone }).toEqual({ loaded: back, replaced: back, unanswered: back, gone: back });
    expect(app.unexpectedFailures).toEqual([]);
  }
  finally {
    held.release();
    await held.closeAsync();
  }
});
