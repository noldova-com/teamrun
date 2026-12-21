/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Locator, type Page, expect } from "playwright/test";

import { DocsShot } from "./fixtures/docs-shot.ts";
import type { IPointerPoint } from "./fixtures/i-pointer-point.ts";
import { PointerPlace } from "./fixtures/pointer-place.ts";
import { test } from "./fixtures/teamrun-app.fixture.ts";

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
      await DocsShot.takeAsync(page, "pointer-check", row);

      expect(hover, `the pointer on ${name} before the shot`).toMatch(/, hovered$/u);
      expect([await PointerPlace.readAsync(page), await hoverOfAsync(page, point)], `the pointer on ${name} after the shot`).toEqual([point, hover]);
    }
    await page.reload();
    await expect(member).toBeVisible({ timeout: 60_000 });
    await page.mouse.move(corner.x, corner.y);
    await DocsShot.takeAsync(page, "pointer-check", row);

    expect(await PointerPlace.readAsync(page), "the pointer on the window row's corner after a shot in the reloaded window").toEqual(corner);
    expect(app.unexpectedFailures).toEqual([]);
  });
