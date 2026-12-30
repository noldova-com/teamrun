/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import type { Frame, Locator, Page } from "playwright";

import type { IElementCount } from "./interfaces/i-element-count.ts";
import type { ISettleLimits } from "./interfaces/i-settle-limits.ts";
import type { ISettleTarget } from "./interfaces/i-settle-target.ts";
import { ProfileException } from "./profile.exception.ts";

export class ProfileScenarios {
  public static readonly STRESS_TITLE: RegExp = /\d[\d,]* messages/;
  private static readonly TYPED: number = 40;
  private static readonly TYPE_PAUSE: number = 60;
  private static readonly SCROLL_STEPS: number = 60;
  private static readonly SCROLL_DELTA: number = -400;
  private static readonly SCROLL_PAUSE: number = 25;
  private static readonly DRAG_STEPS: number = 60;
  private static readonly DRAG_GRIP: number = 4;
  private static readonly IDLE: number = 5000;
  private static readonly LONG_IDLE: number = 8000;
  private static readonly NEW_CHAT: string = "New chat";
  private static readonly NEW_CHATS: number = 3;
  private static readonly TAB_ROUNDS: number = 3;
  private static readonly SETTLE: number = 1500;
  private static readonly SHORT_SETTLE: number = 300;
  private static readonly OPEN_LIMIT: number = 60_000;
  private static readonly IMAGE_LIMIT: number = 30_000;
  private static readonly WRITTEN_IMAGE_LIMIT: number = 90_000;
  private static readonly MENU_STEPS: number = 12;
  private static readonly SUBMENU_STEPS: number = 6;
  private static readonly REVEAL_STEPS: number = 80;
  private static readonly REVEAL_SCROLL: number = 500;
  private static readonly STABLE_FRAMES: number = 10;
  private static readonly SETTLE_FRAMES: number = 600;
  private static readonly SETTLE_LIMIT: number = 15_000;
  private static readonly TAB_GROUP: string = "nol-tab-group";
  private static readonly COMPOSER: string = "textarea.nol-teamrun-composer-text";
  private static readonly IMAGE_FRAME: string = ".nol-teamrun-image-frame:visible";
  private static readonly VIEWER_IMAGE: string = "nol-teamrun-image-viewer img, .nol-teamrun-image-viewer img";
  private static readonly VIEWPORT: string = "nol-teamrun-history .nol-virtual-list-viewport:visible";

  public readonly names: readonly string[];
  private readonly page: Page;
  private readonly frame: Frame;
  private readonly log: (text: string) => void;
  private readonly all: ReadonlyMap<string, () => Promise<void>>;

  public constructor(page: Page, frame: Frame, log: (text: string) => void) {
    this.page = page;
    this.frame = frame;
    this.log = log;
    this.all = new Map<string, () => Promise<void>>([
      ["idle-start", () => delay(ProfileScenarios.IDLE)],
      ["open-stress", () => this.openStressAsync()],
      ["type-stress", () => this.typeAsync()],
      ["scroll-stress", () => this.scrollAsync()],
      ["drag-stress", () => this.dragAsync()],
      ["idle-stress", () => delay(ProfileScenarios.IDLE)],
      ["new-chats", () => this.newChatsAsync()],
      ["type-short", () => this.typeAsync()],
      ["split-stress", () => this.splitAsync()],
      ["type-all-open", () => this.typeAsync()],
      ["scroll-all-open", () => this.scrollAsync()],
      ["switch-tabs", () => this.switchTabsAsync()],
      ["idle-all-open", () => delay(ProfileScenarios.LONG_IDLE)],
      ["open-image", () => this.openImageAsync(t => t.first(), ProfileScenarios.IMAGE_LIMIT)],
      ["open-written-image-again", () => this.openImageAsync(t => t.last(), ProfileScenarios.WRITTEN_IMAGE_LIMIT)]
    ]);
    this.names = [...this.all.keys()];
  }

  public static async settleFramesAsync(t: ISettleTarget, { stable, limit, milliseconds }: ISettleLimits, frame: (callback: () => void) => number = requestAnimationFrame,
    cancelFrame: (handle: number) => void = cancelAnimationFrame, wait: (callback: () => void, after: number) => number = setTimeout,
    cancelWait: (handle: number) => void = clearTimeout): Promise<boolean> {
    const deadline = performance.now() + milliseconds;
    let last = "";
    let same = 0;
    for (let count = 0; count < limit && same < stable && performance.now() < deadline; count++) {
      await new Promise<void>(resolve => {
        const next = frame(() => {
          cancelWait(late);
          resolve();
        });
        const late = wait(() => {
          cancelFrame(next);
          resolve();
        }, Math.max(0, deadline - performance.now()));
      });
      const now = `${t.scrollTop}/${t.scrollHeight}/${t.querySelectorAll(".nol-virtual-list-slot").length}`;
      same = now === last ? same + 1 : 0;
      last = now;
    }
    return same >= stable;
  }

  public workOf(name: string): () => Promise<void> {
    return this.all.get(name)!;
  }

  public async revealImageAsync(): Promise<void> {
    const viewport = this.frame.locator(ProfileScenarios.VIEWPORT).first();
    const frames = this.frame.locator(ProfileScenarios.IMAGE_FRAME);
    let atBottom = false;
    for (let i = 0; i < ProfileScenarios.REVEAL_STEPS && !atBottom; i++) {
      await viewport.evaluate((t: HTMLElement) => t.scrollTop = t.scrollHeight);
      await this.settleAsync(viewport);
      atBottom = await viewport.evaluate((t: HTMLElement) => t.scrollTop + t.clientHeight >= t.scrollHeight - 1);
    }
    let atTop = false;
    for (let i = 0; i < ProfileScenarios.REVEAL_STEPS && !atTop && await frames.count() === 0; i++) {
      atTop = await viewport.evaluate((t: HTMLElement, step: number) => {
        t.scrollTop -= step;
        return t.scrollTop === 0;
      }, ProfileScenarios.REVEAL_SCROLL);
      await this.settleAsync(viewport);
    }
    const count = await frames.count();
    if (count === 0)
      throw new ProfileException(`No image preview showed in the history, scrolled ${atBottom ? "from its end" : "without reaching its end"} `
        + `${atTop ? "to its start" : `for ${ProfileScenarios.REVEAL_STEPS} steps`}.`);
    this.log(`revealed image previews: ${count}`);
  }

  private get titles(): Locator {
    return this.frame.locator(".nol-teamrun-conversation-title");
  }

  private get tabs(): Locator {
    return this.frame.locator("nol-tab[data-tab-key^='document/']");
  }

  private async openStressAsync(): Promise<void> {
    const row = this.titles.filter({ hasText: ProfileScenarios.STRESS_TITLE }).first();
    if (await row.count() === 0)
      throw new ProfileException("No stress chat in the explorer; run with --seed.");
    await row.dblclick();
    await this.frame.locator(".nol-virtual-list-slot:visible, .empty:visible").first().waitFor({ timeout: ProfileScenarios.OPEN_LIMIT });
    await delay(ProfileScenarios.SETTLE);
  }

  private async typeAsync(): Promise<void> {
    await this.frame.locator(`${ProfileScenarios.COMPOSER}:visible`).first().click();
    for (let i = 0; i < ProfileScenarios.TYPED; i++) {
      await this.page.keyboard.type(String.fromCharCode(97 + i % 26));
      await delay(ProfileScenarios.TYPE_PAUSE);
    }
    await delay(ProfileScenarios.SHORT_SETTLE);
    await this.page.keyboard.press("Control+A");
    await this.page.keyboard.press("Backspace");
    await delay(ProfileScenarios.SHORT_SETTLE);
  }

  private async scrollAsync(): Promise<void> {
    const box = await this.frame.locator(ProfileScenarios.VIEWPORT).first().boundingBox();
    if (Object.isNull(box))
      throw new ProfileException("No visible history viewport.");
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < ProfileScenarios.SCROLL_STEPS; i++) {
      await this.page.mouse.wheel(0, ProfileScenarios.SCROLL_DELTA);
      await delay(ProfileScenarios.SCROLL_PAUSE);
    }
    await delay(500);
  }

  private async dragAsync(): Promise<void> {
    const viewport = this.frame.locator(ProfileScenarios.VIEWPORT).first();
    await viewport.evaluate((t: HTMLElement) => t.scrollTop = t.scrollHeight);
    await this.settleAsync(viewport);
    const box = await viewport.boundingBox();
    if (Object.isNull(box))
      throw new ProfileException("No visible history viewport.");
    const inner = await viewport.evaluate((t: HTMLElement) => ({ width: t.clientWidth, height: t.clientHeight }));
    const x = box.x + (inner.width + box.width) / 2;
    const bottom = box.y + inner.height - ProfileScenarios.DRAG_GRIP;
    const top = box.y + ProfileScenarios.DRAG_GRIP;
    await this.page.mouse.move(x, bottom);
    await this.page.mouse.down();
    await this.dragLegAsync(x, bottom, top);
    const reached = await viewport.evaluate((t: HTMLElement) => t.scrollTop);
    this.log(`thumb drag reached scrollTop ${reached}`);
    if (reached > inner.height)
      throw new ProfileException(`The thumb drag didn't move the history to its start: scrollTop ${reached}.`);
    await this.dragLegAsync(x, top, bottom);
    await this.page.mouse.up();
    await delay(500);
  }

  private async dragLegAsync(x: number, from: number, to: number): Promise<void> {
    for (let i = 1; i <= ProfileScenarios.DRAG_STEPS; i++) {
      await this.page.mouse.move(x, from + (to - from) * i / ProfileScenarios.DRAG_STEPS);
      await delay(ProfileScenarios.SCROLL_PAUSE);
    }
  }

  private async newChatsAsync(): Promise<void> {
    for (let i = 0; i < ProfileScenarios.NEW_CHATS; i++) {
      await this.frame.locator("nol-teamrun-projects-view").getByRole("button", { name: ProfileScenarios.NEW_CHAT, exact: true }).click();
      await this.frame.getByRole("tab", { name: ProfileScenarios.NEW_CHAT, selected: true }).first().waitFor({ timeout: ProfileScenarios.OPEN_LIMIT });
      if (i > 0)
        await this.frame.locator(`${ProfileScenarios.COMPOSER}:focus`).waitFor({ timeout: ProfileScenarios.OPEN_LIMIT });
      await delay(ProfileScenarios.SETTLE);
    }
    this.log(`tabs after new chats: ${await this.tabs.count()}`);
  }

  private async splitAsync(): Promise<void> {
    const groups = this.frame.locator(ProfileScenarios.TAB_GROUP);
    const before = await groups.count();
    await this.tabs.filter({ hasText: ProfileScenarios.STRESS_TITLE }).first().focus();
    await this.page.keyboard.press("Shift+F10");
    await this.frame.getByRole("menu").first().waitFor();
    await this.moveToAsync("Split", ProfileScenarios.MENU_STEPS, "ArrowRight");
    await this.frame.getByRole("menuitem", { name: "Split right" }).waitFor();
    await this.moveToAsync("Split right", ProfileScenarios.SUBMENU_STEPS, "Enter");
    const groupsAfter: IElementCount = { selector: ProfileScenarios.TAB_GROUP, count: before };
    await this.frame.waitForFunction(({ selector, count }: IElementCount) => document.querySelectorAll(selector).length > count, groupsAfter);
    await groups.first().click({ position: { x: 5, y: 5 } });
    await this.openStressAsync();
    this.log(`tabs after split: ${await this.tabs.count()}, groups: ${await groups.count()}`);
  }

  private async moveToAsync(label: string, steps: number, then: string): Promise<void> {
    for (let i = 0; i < steps; i++) {
      if ((await this.frame.evaluate(() => document.activeElement?.textContent ?? "")).includes(label)) {
        await this.page.keyboard.press(then);
        return;
      }
      await this.page.keyboard.press("ArrowDown");
    }
    throw new ProfileException(`The menu didn't reach "${label}" in ${steps} steps.`);
  }

  private async settleAsync(viewport: Locator): Promise<void> {
    const limits: ISettleLimits = { stable: ProfileScenarios.STABLE_FRAMES, limit: ProfileScenarios.SETTLE_FRAMES, milliseconds: ProfileScenarios.SETTLE_LIMIT };
    const settled = await viewport.evaluate(ProfileScenarios.settleFramesAsync, limits);
    if (!settled)
      throw new ProfileException(`The history didn't settle within ${ProfileScenarios.SETTLE_FRAMES} frames `
        + `or ${ProfileScenarios.SETTLE_LIMIT / 1000} s.`);
  }

  private async switchTabsAsync(): Promise<void> {
    const count = await this.tabs.count();
    for (let round = 0; round < ProfileScenarios.TAB_ROUNDS; round++)
      for (let i = 0; i < count; i++) {
        await this.tabs.nth(i).click();
        await delay(400);
      }
  }

  private async openImageAsync(pick: (frames: Locator) => Locator, limit: number): Promise<void> {
    const frames = this.frame.locator(ProfileScenarios.IMAGE_FRAME);
    if (await frames.count() === 0)
      throw new ProfileException("No visible image.");
    const started = Date.now();
    await pick(frames).click();
    await this.frame.locator(ProfileScenarios.VIEWER_IMAGE).first().waitFor({ timeout: limit });
    this.log(`the image viewer showed its image after ${Date.now() - started} ms`);
    await this.page.keyboard.press("Escape");
    await delay(500);
  }
}
