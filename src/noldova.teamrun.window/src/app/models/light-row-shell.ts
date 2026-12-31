/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { LightRowLook } from "./light-row-look";
import { LightTextWidth } from "./light-text-width";

export class LightRowShell {
  private readonly element: HTMLElement;
  private readonly look: LightRowLook;
  private readonly room: number;
  private readonly statsWidth: number;
  private readonly widths: ReadonlyMap<string, LightTextWidth>;

  private constructor(element: HTMLElement, look: LightRowLook, room: number, statsWidth: number, widths: ReadonlyMap<string, LightTextWidth>) {
    this.element = element;
    this.look = look;
    this.room = room;
    this.statsWidth = statsWidth;
    this.widths = widths;
  }

  public static of(full: HTMLElement, look: LightRowLook): LightRowShell | null {
    const parts = new Map([[Resources.lightTimeSelector, look.time], [Resources.nameTextSelector, look.name],
      [Resources.lightStatsSelector, look.stats]]);
    const widths = new Map<string, LightTextWidth>();
    for (const [selector, text] of parts) {
      const part = full.querySelector(selector);
      if (Object.isNull(part) ? !Object.isNull(text) : part.textContent.trim() !== text)
        return null;
      if (!Object.isNull(part))
        widths.set(selector, new LightTextWidth(part));
    }
    const lines = new Map([[Resources.lightFilesTitleSelector, look.files?.title ?? null], [Resources.lightErrorSelector, look.error],
      [Resources.lightOutcomeSelector, look.outcome]]);
    if (!LightRowShell.showsCheck(full, look.check) || [...lines].some(([selector, text]) => (full.querySelector(selector)?.textContent ?? null) !== text))
      return null;
    const stats = full.querySelector(Resources.lightStatsSelector);
    if (!Object.isNull(stats) && Object.isNull(stats.closest(Resources.lightStatsMeasuredSelector)))
      return null;
    const copy = full.querySelector(Resources.lightCopySelector);
    if (!Object.isNull(copy) && copy.getAttribute(Resources.labelAttribute) !== Resources.copyMessageLabel)
      return null;
    const label = full.querySelector(Resources.lightLabelSelector);
    const header = full.querySelector(Resources.rowStartRowSelector);
    const room = Object.isNull(header) ? Number.POSITIVE_INFINITY : LightRowShell.roomIn(header);
    if (Object.isNull(full.querySelector(Resources.lightTextSelector)) !== Object.isNull(look.text)
      || label?.textContent.includes(look.fullTime) !== true || room < 0)
      return null;
    const element = document.importNode(full, true);
    element.querySelector(Resources.lightTextSelector)?.replaceChildren();
    for (const part of [element, ...element.querySelectorAll(Resources.anyElementSelector)]) {
      [...part.childNodes].filter(t => t instanceof Comment).forEach(t => t.remove());
      Resources.lightLeftAttributes.forEach(t => part.removeAttribute(t));
      part.classList.remove(Resources.lightLeftClass);
    }
    return new LightRowShell(element, look, room, stats?.getBoundingClientRect().width ?? 0, widths);
  }

  public isFor(look: LightRowLook): boolean {
    return this.look.hasAuthorOf(look);
  }

  public draw(look: LightRowLook, text: HTMLElement | null, labelId: string, placeClasses: readonly string[]): HTMLElement | null {
    const statsGrowth = this.growth(Resources.lightStatsSelector, this.look.stats, look.stats);
    const growth = this.growth(Resources.lightTimeSelector, this.look.time, look.time) + this.growth(Resources.nameTextSelector, this.look.name, look.name)
      + statsGrowth;
    if (growth > this.room)
      return null;
    const row = document.importNode(this.element, true);
    row.className = [...look.classes, ...placeClasses].join(Resources.classSeparator);
    row.setAttribute(Resources.messageIdAttribute, look.messageId);
    if (!Object.isNull(text))
      row.querySelector(Resources.lightTextSelector)?.replaceWith(text);
    for (const label of row.querySelectorAll(Resources.lightLabelSelector)) {
      label.id = labelId;
      label.textContent = label.textContent.replace(this.look.fullTime, look.fullTime);
    }
    for (const time of row.querySelectorAll(Resources.lightTimeSelector)) {
      time.textContent = look.time;
      time.setAttribute(Resources.dateTimeAttribute, look.at.toISOString());
      time.setAttribute(Resources.labelAttribute, look.fullTime);
    }
    this.nameIn(row, look);
    if (!Object.isNull(look.error))
      LightRowShell.replaceText(row.querySelector(Resources.lightErrorSelector), look.error);
    if (!Object.isNull(look.outcome))
      LightRowShell.replaceText(row.querySelector(Resources.lightOutcomeSelector), look.outcome);
    if (!Object.isNull(look.files)) {
      LightRowShell.replaceText(row.querySelector(Resources.lightFilesTitleSelector), look.files.title);
      LightRowShell.replaceText(row.querySelector(Resources.lightFilesAddedSelector), `${Resources.diffAddedPrefix}${look.files.additions}`);
      LightRowShell.replaceText(row.querySelector(Resources.lightFilesRemovedSelector), `${Resources.diffRemovedPrefix}${look.files.deletions}`);
    }
    if (!Object.isNull(look.stats)) {
      LightRowShell.replaceText(row.querySelector(Resources.lightStatsSelector), look.stats);
      row.querySelector(Resources.lightStatsSelector)?.setAttribute(Resources.labelAttribute, Resources.formatShowStats(look.stats));
      row.querySelector<HTMLElement>(Resources.statsRowSelector)?.style.setProperty(Resources.statsWidthProperty, `${this.statsWidth + statsGrowth}px`);
    }
    return row;
  }

  private nameIn(row: HTMLElement, look: LightRowLook): void {
    const name = look.name;
    if (Object.isNull(name))
      return;
    row.querySelector(Resources.lightToggleSelector)?.setAttribute(Resources.labelAttribute, name);
    row.querySelector(Resources.lightWorkedSelector)?.setAttribute(Resources.workedAttribute, look.worked);
    const parts = [...row.querySelectorAll(Resources.nameTextSelector)].flatMap(t => [...t.childNodes]).filter(t => t instanceof Text);
    for (const [index, part] of name.split(Resources.workSeparator).entries())
      parts.at(index)?.replaceWith(part);
    for (const [index, part] of [...row.querySelectorAll(Resources.lightMinimumSelector)].entries())
      part.setAttribute(Resources.wordsAttribute, look.minimum.slice(index, index + 1).join(String.empty));
  }

  private growth(selector: string, from: string | null, to: string | null): number {
    const width = this.widths.get(selector);
    return Object.isUndefined(width) || Object.isNull(from) || Object.isNull(to) ? 0 : width.growth(from, to);
  }

  private static showsCheck(full: HTMLElement, check: string | null): boolean {
    if (Object.isNull(check) && !Object.isNull(full.querySelector(Resources.lightCheckTextSelector)))
      return false;
    return (full.querySelector(Resources.lightCheckSelector)?.getAttribute(Resources.checkLookAttribute) ?? null) === check;
  }

  private static replaceText(element: Element | null, text: string): void {
    if (Object.isNull(element))
      return;
    const shown = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode();
    if (!Object.isNull(shown))
      shown.nodeValue = text;
  }

  private static roomIn(header: Element): number {
    const box = header.getBoundingClientRect();
    const boxes = [...header.children].map(t => new DOMRect(t.getBoundingClientRect().left, t.getBoundingClientRect().top,
      t.getBoundingClientRect().width + Number.parseFloat(getComputedStyle(t).marginInlineEnd), t.getBoundingClientRect().height)).filter(t => t.height > 0);
    const isOnOneLine = boxes.every(t => boxes.every(u => t.top < u.bottom && u.top < t.bottom));
    const words = header.querySelector(Resources.nameTextSelector);
    const isWhole = Object.isNull(words) || words.scrollWidth <= words.clientWidth;
    return isOnOneLine && isWhole ? box.right - Math.max(...boxes.map(t => t.right)) - Resources.lightRoomMargin : -1;
  }
}
