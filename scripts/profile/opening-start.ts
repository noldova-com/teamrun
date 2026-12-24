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

import type { IOpeningWatch } from "./interfaces/i-opening-watch.ts";
import { OpeningChat } from "./opening-chat.ts";
import { OpeningTable } from "./opening-table.ts";
import { ProfileException } from "./profile.exception.ts";
import type { ProfiledApp } from "./profiled-app.ts";

export class OpeningStart {
  private static readonly TITLES: string = ".nol-teamrun-conversation-title";
  private static readonly TABS: string = "nol-tab[data-tab-key^='document/']";
  private static readonly VIEWPORT: string = "nol-teamrun-history .nol-virtual-list-viewport:visible";
  private static readonly OTHER_TITLE: string = "40 messages";
  private static readonly CLICK: string = "click";
  private static readonly AFTER_START: number = 1000;
  private static readonly SETTLE: number = 1500;
  private static readonly SHORT_SETTLE: number = 300;
  private static readonly OPEN_LIMIT: number = 60_000;
  private static readonly JUMP_LIMIT: number = 2000;
  private static readonly END_STEPS: number = 40;
  private static readonly END_PAUSE: number = 50;
  private static readonly TAB_LIMIT: number = 12;
  private static readonly DRAG_INSET: number = 4;
  private static readonly DRAG_OUT: number = 40;

  private readonly app: ProfiledApp;
  private readonly chat: OpeningChat;

  public constructor(app: ProfiledApp, chat: OpeningChat) {
    this.app = app;
    this.chat = chat;
  }

  public async measureAsync(): Promise<ReadonlyMap<string, number | null>> {
    const times = new Map<string, number | null>();
    await delay(OpeningStart.AFTER_START);
    times.set(OpeningTable.FIRST, await this.openAsync());
    await delay(OpeningStart.SETTLE);
    times.set(OpeningTable.JUMP, await this.jumpAsync());
    await this.scrollToEndAsync();
    await this.titleOf(OpeningStart.OTHER_TITLE).click();
    await delay(OpeningStart.SETTLE);
    times.set(OpeningTable.AGAIN, await this.openAsync());
    await delay(OpeningStart.SETTLE);
    await this.closeTabsAsync();
    return times;
  }

  private async openAsync(): Promise<number | null> {
    const title = this.titleOf(this.chat.title);
    await title.scrollIntoViewIfNeeded();
    await this.watchAsync({ mark: this.chat.newest, event: OpeningStart.CLICK, limit: OpeningStart.OPEN_LIMIT });
    await title.click();
    return this.readAsync();
  }

  private async jumpAsync(): Promise<number | null> {
    const viewport = this.viewport;
    const box = await viewport.boundingBox();
    if (Object.isNull(box))
      throw new ProfileException("No visible history viewport.");
    const width = await viewport.evaluate((t: HTMLElement) => t.clientWidth);
    const x = box.x + (width + box.width) / 2;
    const mouse = this.app.page.mouse;
    await mouse.move(x, box.y + box.height - OpeningStart.DRAG_INSET);
    await mouse.down();
    await this.watchAsync({ mark: this.chat.first, event: null, limit: OpeningStart.JUMP_LIMIT });
    await mouse.move(x, box.y - OpeningStart.DRAG_OUT);
    const time = await this.readAsync();
    await mouse.up();
    return time;
  }

  private async scrollToEndAsync(): Promise<void> {
    for (let step = 0; step < OpeningStart.END_STEPS; step++) {
      await this.viewport.evaluate((t: HTMLElement) => t.scrollTop = t.scrollHeight);
      await delay(OpeningStart.END_PAUSE);
    }
  }

  private async closeTabsAsync(): Promise<void> {
    const tabs = this.app.frame.locator(OpeningStart.TABS);
    for (let index = 0; index < OpeningStart.TAB_LIMIT && await tabs.count() > 0; index++) {
      await tabs.first().click({ button: "middle" });
      await delay(OpeningStart.SHORT_SETTLE);
    }
    if (await tabs.count() > 0)
      throw new ProfileException("The chats' tabs didn't close, so the next start would open them again.");
    await delay(OpeningStart.SETTLE);
  }

  private async watchAsync(watch: IOpeningWatch): Promise<void> {
    await this.app.frame.evaluate(({ mark, event, limit }) => {
      const paint = (): Promise<number> => new Promise(resolve => requestAnimationFrame(() => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => resolve(performance.now());
        channel.port2.postMessage(null);
      }));
      const isShown = (): boolean => [...document.querySelectorAll<HTMLElement>("nol-teamrun-history .nol-virtual-list-viewport")]
        .filter(t => t.offsetParent !== null && t.clientHeight > 0)
        .some(viewport => {
          const box = viewport.getBoundingClientRect();
          return [...viewport.querySelectorAll<HTMLElement>(".nol-virtual-list-slot")]
            .filter(t => {
              const slot = t.getBoundingClientRect();
              return slot.height > 0 && slot.bottom > box.top && slot.top < box.bottom;
            })
            .some(t => t.textContent.includes(mark));
        });
      const watchAsync = async (): Promise<number | null> => {
        const from = event === null ? performance.now()
          : await new Promise<number>(resolve => document.addEventListener(event, t => resolve(t.timeStamp), { capture: true, once: true }));
        for (let now = from; now - from < limit;) {
          now = await paint();
          if (isShown())
            return now - from;
        }
        return null;
      };
      window.__opening = watchAsync();
    }, watch);
  }

  private readAsync(): Promise<number | null> {
    return this.app.frame.evaluate(() => window.__opening);
  }

  private titleOf(title: string): Locator {
    return this.app.frame.locator(OpeningStart.TITLES).filter({ hasText: new RegExp(`^\\s*${title}\\s*$`, "u") }).first();
  }

  private get viewport(): Locator {
    return this.app.frame.locator(OpeningStart.VIEWPORT).first();
  }
}
