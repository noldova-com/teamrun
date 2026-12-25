/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setTimeout as delay } from "node:timers/promises";

import "@noldova/context.core";
import type { Locator } from "playwright";

import type { IOpeningSight } from "./interfaces/i-opening-sight.ts";
import type { IOpeningWatch } from "./interfaces/i-opening-watch.ts";
import { OpeningChat } from "./opening-chat.ts";
import { OpeningTable } from "./opening-table.ts";
import { OpeningTabs } from "./opening-tabs.ts";
import { ProfileException } from "./profile.exception.ts";
import type { ProfiledApp } from "./profiled-app.ts";

export class OpeningStart {
  private static readonly TITLES: string = ".nol-teamrun-conversation-title";
  private static readonly VIEWPORT: string = "nol-teamrun-history .nol-virtual-list-viewport:visible";
  private static readonly OTHER_TITLE: string = "40 messages";
  private static readonly CLICK: string = "click";
  private static readonly KEY_DOWN: string = "keydown";
  private static readonly FIRST_KEY: string = "Home";
  private static readonly AFTER_START: number = 1000;
  private static readonly SETTLE: number = 1500;
  private static readonly OPEN_LIMIT: number = 60_000;
  private static readonly JUMP_LIMIT: number = 2000;
  private static readonly QUIET: number = 1500;
  private static readonly SCROLL_STEP: number = 300;
  private static readonly SCROLL_LIMIT: number = 200;
  private static readonly END_STEPS: number = 40;
  private static readonly END_PAUSE: number = 50;

  private readonly app: ProfiledApp;
  private readonly chat: OpeningChat;
  private readonly tabs: OpeningTabs;

  public constructor(app: ProfiledApp, chat: OpeningChat) {
    this.app = app;
    this.chat = chat;
    this.tabs = new OpeningTabs(app);
  }

  public async measureAsync(): Promise<ReadonlyMap<string, IOpeningSight>> {
    const sights = new Map<string, IOpeningSight>();
    await delay(OpeningStart.AFTER_START);
    if (await this.tabs.isAnyOpenAsync())
      throw new ProfileException("A chat is still open from an earlier start, so its next opening wouldn't be the first.");
    sights.set(OpeningTable.FIRST, await this.openAsync(this.chat.newest));
    sights.set(OpeningTable.JUMP, await this.jumpAsync());
    await this.scrollToEndAsync();
    await this.leaveAsync();
    sights.set(OpeningTable.AGAIN, await this.openAsync(this.chat.newest));
    if (this.chat === OpeningChat.FOLDED) {
      await this.scrollToKeptAsync();
      await this.leaveAsync();
      sights.set(OpeningTable.KEPT, await this.openAsync(this.chat.kept));
      await this.scrollToEndAsync();
    }
    await delay(OpeningStart.SETTLE);
    await this.tabs.closeAsync();
    return sights;
  }

  private async leaveAsync(): Promise<void> {
    await this.titleOf(OpeningStart.OTHER_TITLE).click();
    await delay(OpeningStart.SETTLE);
  }

  private async openAsync(mark: string): Promise<IOpeningSight> {
    const title = this.titleOf(this.chat.title);
    await title.scrollIntoViewIfNeeded();
    await this.watchAsync({ mark, event: OpeningStart.CLICK, limit: OpeningStart.OPEN_LIMIT, quiet: OpeningStart.QUIET });
    await title.click();
    return this.readAsync();
  }

  private async jumpAsync(): Promise<IOpeningSight> {
    await this.viewport.focus();
    await this.watchAsync({ mark: this.chat.first, event: OpeningStart.KEY_DOWN, limit: OpeningStart.JUMP_LIMIT, quiet: 0 });
    await this.app.page.keyboard.press(OpeningStart.FIRST_KEY);
    return this.readAsync();
  }

  private async scrollToKeptAsync(): Promise<void> {
    for (let step = 0; step < OpeningStart.SCROLL_LIMIT; step++) {
      const place = await this.viewport.evaluate((viewport: HTMLElement, { mark, move }) => {
        const slot = [...viewport.querySelectorAll<HTMLElement>(".nol-virtual-list-slot")].find(t => t.textContent.includes(mark));
        const top = slot === undefined ? null : slot.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
        if (top !== null && top >= 0)
          return top;
        viewport.dispatchEvent(new WheelEvent("wheel", { deltaY: -move, bubbles: true }));
        viewport.scrollTop -= move;
        return null;
      }, { mark: this.chat.kept, move: OpeningStart.SCROLL_STEP });
      await delay(OpeningStart.END_PAUSE);
      if (!Object.isNull(place)) {
        await delay(OpeningStart.SETTLE);
        return;
      }
    }
    throw new ProfileException("The chat didn't scroll to the place its next opening keeps.");
  }

  private async scrollToEndAsync(): Promise<void> {
    for (let step = 0; step < OpeningStart.END_STEPS; step++) {
      await this.viewport.evaluate((t: HTMLElement) => t.scrollTop = t.scrollHeight);
      await delay(OpeningStart.END_PAUSE);
    }
  }

  private async watchAsync(watch: IOpeningWatch): Promise<void> {
    await this.app.frame.evaluate(({ mark, event, limit, quiet }) => {
      const paint = (): Promise<number> => new Promise(resolve => requestAnimationFrame(() => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve(performance.now());
        channel.port2.postMessage(null);
      }));
      const viewports = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("nol-teamrun-history .nol-virtual-list-viewport")]
        .filter(t => t.offsetParent !== null && t.clientHeight > 0);
      const slotsIn = (viewport: HTMLElement): HTMLElement[] => {
        const box = viewport.getBoundingClientRect();
        return [...viewport.querySelectorAll<HTMLElement>(".nol-virtual-list-slot")].filter(t => {
          const slot = t.getBoundingClientRect();
          return slot.height > 0 && slot.bottom > box.top && slot.top < box.bottom;
        });
      };
      const isShown = (): boolean => viewports().some(viewport => slotsIn(viewport).some(t => t.textContent.includes(mark)));
      const sight = (): string => viewports().flatMap(viewport => {
        const box = viewport.getBoundingClientRect();
        return slotsIn(viewport).flatMap(slot => [...slot.querySelectorAll<HTMLElement>("*")].flatMap(t => {
          const words = [...t.childNodes].filter(u => u instanceof Text).map(u => u.data.trim()).join("");
          const place = t.getBoundingClientRect();
          const isIn = place.height > 0 && place.bottom > box.top && place.top < box.bottom && t.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          return words === "" || !isIn ? [] : [`${words.replace(/\d+ ?(?:ms|s|m|h|min)\b/gu, "#")} ${Math.round(place.top)} ${Math.round(place.left)} ${Math.round(place.height)}`];
        }));
      }).join("\n");
      const watchAsync = async (): Promise<IOpeningSight> => {
        let seen = sight();
        const from = await new Promise<number>(resolve => document.addEventListener(event, t => resolve(t.timeStamp), { capture: true, once: true }));
        let shown: number | null = null;
        let last: number | null = null;
        let changes = 0;
        for (let now = from; now - from < limit && (shown === null || now - from - Math.max(shown, last ?? 0) < quiet);) {
          now = await paint();
          const isMarked = shown === null && isShown();
          const next = sight();
          if (isMarked)
            shown = now - from;
          if (next !== seen && next !== "") {
            changes += last === null ? 0 : 1;
            last = now - from;
          }
          seen = next;
        }
        return { shown, last, changes };
      };
      window.__opening = watchAsync();
    }, watch);
  }

  private readAsync(): Promise<IOpeningSight> {
    return this.app.frame.evaluate(() => window.__opening);
  }

  private titleOf(title: string): Locator {
    return this.app.frame.locator(OpeningStart.TITLES).filter({ hasText: new RegExp(`^\\s*${title}\\s*$`, "u") }).first();
  }

  private get viewport(): Locator {
    return this.app.frame.locator(OpeningStart.VIEWPORT).first();
  }
}
