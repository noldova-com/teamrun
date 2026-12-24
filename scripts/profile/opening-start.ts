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

  public async measureAsync(): Promise<ReadonlyMap<string, number | null>> {
    const times = new Map<string, number | null>();
    await delay(OpeningStart.AFTER_START);
    if (await this.tabs.isAnyOpenAsync())
      throw new ProfileException("A chat is still open from an earlier start, so its next opening wouldn't be the first.");
    times.set(OpeningTable.FIRST, await this.openAsync());
    await delay(OpeningStart.SETTLE);
    times.set(OpeningTable.JUMP, await this.jumpAsync());
    await this.scrollToEndAsync();
    await this.titleOf(OpeningStart.OTHER_TITLE).click();
    await delay(OpeningStart.SETTLE);
    times.set(OpeningTable.AGAIN, await this.openAsync());
    await delay(OpeningStart.SETTLE);
    await this.tabs.closeAsync();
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
    await this.viewport.focus();
    await this.watchAsync({ mark: this.chat.first, event: OpeningStart.KEY_DOWN, limit: OpeningStart.JUMP_LIMIT });
    await this.app.page.keyboard.press(OpeningStart.FIRST_KEY);
    return this.readAsync();
  }

  private async scrollToEndAsync(): Promise<void> {
    for (let step = 0; step < OpeningStart.END_STEPS; step++) {
      await this.viewport.evaluate((t: HTMLElement) => t.scrollTop = t.scrollHeight);
      await delay(OpeningStart.END_PAUSE);
    }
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
        const from = await new Promise<number>(resolve => document.addEventListener(event, t => resolve(t.timeStamp), { capture: true, once: true }));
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
