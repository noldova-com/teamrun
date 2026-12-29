/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import os from "node:os";

import { type Page, expect } from "playwright/test";

import { TeamRunApp, test } from "./fixtures/teamrun-app.fixture.ts";

interface ISurface {
  readonly name: string;
  readonly isDocked: boolean;
  readonly color: readonly number[];
  readonly layers: readonly number[];
}

const FIRST_WINDOWS_BUILD: number = 22621;
const STEP: number = 5;
const FULL: number = 100;
const OPACITIES: readonly number[] = [FULL, 85, 50];
const LOOKS: readonly ("light" | "dark")[] = ["light", "dark"];
const COLOR_SLACK: number = 3;
const ROW: string = "nol-window-row";
const STATUS_BAR: string = "nol-status-bar";
const CARD: string = ".nol-tab-group-card";
const CHAT: string = "nol-teamrun-history, nol-teamrun-conversation";

const canFade = (): boolean => process.platform === "darwin"
  || process.platform === "win32" && Number(os.release().split(".")[2]) >= FIRST_WINDOWS_BUILD;

const surfacesAsync = (page: Page): Promise<readonly ISurface[]> => page.evaluate(([row, status, card]) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const drawing = canvas.getContext("2d", { willReadFrequently: true });
  if (drawing === null)
    return [];
  const paintedOn = (element: Element): readonly number[] => {
    const colors: string[] = [];
    for (let part: Element | null = element; part !== null; part = part.parentElement)
      colors.unshift(getComputedStyle(part).backgroundColor);
    drawing.clearRect(0, 0, 1, 1);
    for (const color of colors) {
      drawing.fillStyle = color;
      drawing.fillRect(0, 0, 1, 1);
    }
    return [...drawing.getImageData(0, 0, 1, 1).data];
  };
  const areaOf = (element: Element): number => element.getBoundingClientRect().width * element.getBoundingClientRect().height;
  return [...document.querySelectorAll(`${row}, ${status}, ${card}`)].filter(t => t.checkVisibility({ visibilityProperty: true }) && areaOf(t) > 0).map(t => {
    const covering = [...t.querySelectorAll("*")].filter(u => u.checkVisibility({ visibilityProperty: true }) && areaOf(u) >= areaOf(t) / 2);
    const colors = [t, ...covering].map(u => paintedOn(u));
    return {
      name: t.querySelector("[data-tab-key], [role=tab], .nol-tab-group-title")?.textContent?.trim() ?? t.localName,
      isDocked: t.closest("nol-tab-group[data-side]") !== null || t.matches(status),
      color: (colors[0] ?? []).slice(0, 3),
      layers: [...new Set(colors.map(u => Math.round((u[3] ?? 0) / 2.55)))]
    };
  });
}, [ROW, STATUS_BAR, CARD] as const);

const wrongAsync = async (page: Page, opacity: number): Promise<readonly string[]> => {
  const surfaces = await surfacesAsync(page);
  const docked = surfaces.filter(t => t.isDocked);
  const first = docked[0]?.color ?? [];
  return [
    ...[docked.length > 1, surfaces.length > docked.length + 1].every(t => t) ? [] : [`only ${surfaces.map(t => t.name).join()} show`],
    ...surfaces.filter(t => t.layers.some(u => Math.abs(u - opacity) > 1)).map(t => `${t.name} is painted at ${t.layers.join(" and ")} percent`),
    ...docked.filter(t => t.color.some((u, index) => Math.abs(u - (first[index] ?? 0)) > COLOR_SLACK)).map(t => `${t.name} is ${t.color.join()} beside ${first.join()}`)
  ];
};

const setOpacityAsync = async (page: Page, opacity: number): Promise<void> => {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await TeamRunApp.chooseSettingsPageAsync(page, "Appearance");
  const slider = page.getByRole("slider", { name: "Window opacity", exact: true });
  await expect(slider).toBeVisible({ timeout: 30_000 });
  await slider.press("End");
  for (let value = FULL; value > opacity; value -= STEP)
    await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuenow", String(opacity));
};

const showChatAsync = async (page: Page): Promise<void> => {
  await page.getByRole("tree").locator(".nol-teamrun-conversation-row .nol-teamrun-conversation-title").first().click();
  await expect(page.locator(CHAT).first()).toBeVisible();
};

test("the Window opacity slider makes every part of the window equally see-through, with one layer each, in light and dark", async ({ app }) => {
  test.skip(!canFade(), "macOS and Windows 11 from build 22621: elsewhere a window is see-through only in a Wayland session");
  const page = await app.openChatAsync();

  for (const opacity of OPACITIES) {
    await setOpacityAsync(page, opacity);
    for (const place of ["Settings", "the chat"]) {
      if (place === "the chat")
        await showChatAsync(page);
      for (const look of LOOKS) {
        await page.emulateMedia({ colorScheme: look });
        await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme), TeamRunApp.pollOf()).toBe(look);
        await expect.poll(() => wrongAsync(page, opacity), { ...TeamRunApp.pollOf(), message: `${place} at ${opacity} percent in ${look}` }).toEqual([]);
      }
    }
  }

  await page.locator(CARD).filter({ has: page.locator(CHAT) }).first().evaluate(t => {
    const cover = t.appendChild(document.createElement("div"));
    cover.style.cssText = "position: absolute; inset: 0; background-color: var(--nol-panel)";
  });
  expect(await wrongAsync(page, 50)).toEqual([expect.stringContaining("is painted at 50 and 100 percent")]);
});
