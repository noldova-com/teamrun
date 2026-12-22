/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { HistoryView } from "./history-view.fixture";
import { Wait } from "./wait.fixture";

export class ReplyRows {
  private readonly view: HistoryView;

  public constructor(view: HistoryView) {
    this.view = view;
  }

  public static bounds(row: HTMLElement | undefined): DOMRect {
    return row?.querySelector("nol-message")?.getBoundingClientRect() ?? new DOMRect(Number.NaN, Number.NaN);
  }

  public static contentTop(row: HTMLElement | undefined): number {
    return row?.querySelector(".nol-message-main")?.getBoundingClientRect().top ?? Number.NaN;
  }

  public static textBottom(row: HTMLElement | undefined): number {
    return row?.querySelector(".nol-message-content")?.getBoundingClientRect().bottom ?? Number.NaN;
  }

  public static rectOf(line: HTMLElement, part: string): DOMRect {
    return line.querySelector(`.nol-teamrun-usage-hand-off-${part}`)?.getBoundingClientRect() ?? new DOMRect(Number.NaN, Number.NaN);
  }

  public static textOf(line: HTMLElement | undefined, selector: string): readonly string[] {
    return [...line?.querySelectorAll(selector) ?? []].map(t => t.textContent?.trim() ?? "");
  }

  public static workLineAt(row: number, count: number, label: string, isRunning: boolean): readonly string[] {
    return Array.from({ length: count }, (_, index) => index === row
      ? ReplyRows.describeLine([label], isRunning ? 1 : 0, isRunning ? 1 : 0) : ReplyRows.describeLine([], 0, 0));
  }

  private static describeLine(labels: readonly string[], dots: number, stops: number): string {
    return `${labels.length} lines "${labels.join("|")}", ${dots} dots, ${stops} Stop`;
  }

  public workLines(): readonly string[] {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")]
      .map(t => ReplyRows.describeLine(ReplyRows.textOf(t, ".activity-line :is(.activity-text, .activity-label, .name-text)"),
        t.querySelectorAll(".activity-dot").length,
        t.querySelectorAll(".cancel").length));
  }

  public replyOf(text: string): HTMLElement | undefined {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].find(t => t.querySelector(".nol-markdown-view")?.textContent?.trim() === text);
  }

  public openFolderButton(): HTMLButtonElement | null {
    return this.view.element().querySelector<HTMLButtonElement>(".nol-teamrun-history-open-folder");
  }

  public usageLines(): HTMLElement[] {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-usage-hand-off-line")];
  }

  public sessionResetLines(): HTMLElement[] {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-session-reset-line")];
  }

  public wakeLines(): HTMLElement[] {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-wake-line")];
  }

  public lastRow(): HTMLElement | undefined {
    return [...this.view.element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1);
  }

  public titledAsync(title: string): Promise<void> {
    return Wait.typed(() => this.lastRow()?.querySelector(".activity-step-title")?.textContent?.trim(), title);
  }

  public shownOf(text: string, last: string): HTMLElement | undefined {
    return text === last ? this.lastRow() : this.replyOf(text);
  }

  public headersIn(row: HTMLElement | undefined): number {
    return row?.querySelector("nol-message")?.querySelectorAll(":scope > .nol-message-main > .nol-message-header").length ?? -1;
  }

  public headersOf(text: string): number {
    return this.headersIn(this.replyOf(text));
  }

  public workedIn(row: HTMLElement | undefined): string | null {
    return row?.querySelector(".activity-line")?.querySelector(".activity-text, .activity-label")?.textContent?.trim() ?? null;
  }

  public workedOf(text: string): string | null {
    return this.workedIn(this.replyOf(text));
  }

  public workedLines(texts: readonly string[]): (string | null)[] {
    return texts.slice(1).filter(t => t !== "Thanks.").map(t => this.workedOf(t));
  }

  public isLineUnderText(text: string): boolean {
    const row = this.replyOf(text);
    const newest = [...(row?.querySelectorAll(".nol-markdown-view") ?? [])].find(t => t.textContent?.trim() === text);
    const line = row?.querySelector(".activity-line");

    return !Object.isUndefined(newest) && !Object.isNullOrUndefined(line) && line.getBoundingClientRect().top >= newest.getBoundingClientRect().bottom - 0.5;
  }

  public isLineAtEnd(text: string): boolean {
    const row = this.replyOf(text);
    const end = row?.querySelector(".activity-step") ?? row?.querySelector(".activity-line");
    const content = row?.querySelector(".nol-message-content");

    return !Object.isNullOrUndefined(end) && !Object.isNullOrUndefined(content)
      && end.getBoundingClientRect().bottom <= content.getBoundingClientRect().bottom + 0.5
      && [...content.querySelectorAll(".nol-markdown-view")].every(t => t.getBoundingClientRect().bottom <= end.getBoundingClientRect().top + 0.5);
  }

  public fontOf(line: HTMLElement | undefined): string {
    return getComputedStyle(line?.querySelector(".wake-reply-text") ?? this.view.element()).fontFamily;
  }
}
