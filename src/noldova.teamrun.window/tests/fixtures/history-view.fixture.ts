/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeDetectorRef, getDebugNode } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { MessagePageParams, MethodName, ReadingPositionSaveParams, type Message } from "@noldova/teamrun.protocol";
import { VirtualListComponent } from "@noldova/ui.components.angular";

import { HistoryComponent } from "../../src/app/components/history/history.component";
import { HistoryMessageComponent } from "../../src/app/components/history-message/history-message.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { Resources } from "../../src/resources";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { ListTrace } from "./list-trace.fixture";
import { PaintedFrames } from "./painted-frames.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

export class HistoryView {
  public static readonly revealLimit: number = 30_000;
  private static readonly openingFrames: number = 5;
  private readonly host: () => ComponentFixture<unknown>;
  private readonly context: () => FakeWindowPartContext;
  private readonly heldStore: () => ChatStoreService;
  private readonly observers: MutationObserver[] = [];
  private framesToOpen: number = 0;

  public constructor(host: () => ComponentFixture<unknown>, context: () => FakeWindowPartContext,
    store: () => ChatStoreService = () => TestBed.inject(ChatStoreService)) {
    this.host = host;
    this.context = context;
    this.heldStore = store;
  }

  public static renderedFrameAsync(): Promise<void> {
    return new Promise<void>(resolve => requestAnimationFrame(() => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    }));
  }

  public fixture(): ComponentFixture<unknown> {
    return this.host();
  }

  public element(): HTMLElement {
    return PartReads.elementOf(this.host().nativeElement);
  }

  public store(): ChatStoreService {
    return this.heldStore();
  }

  public viewport(): HTMLElement | null {
    return this.element().querySelector<HTMLElement>(".nol-virtual-list-viewport");
  }

  public rowOf(index: number): HTMLElement | undefined {
    return [...this.element().querySelectorAll<HTMLElement>(".nol-virtual-list-slot")]
      .find(t => new RegExp(`^Message ${index}(?!\\d)`).test(t.querySelector(".nol-markdown-view")?.textContent?.trim() ?? ""));
  }

  public slotOf(row: number): HTMLElement | null {
    return this.element().querySelector<HTMLElement>(`.nol-virtual-list-slot[data-nol-row="${row}"]`);
  }

  public planCardOf(row: number): Element | null {
    return this.slotOf(row)?.querySelector("nol-teamrun-plan-card") ?? null;
  }

  public subAgentRowOf(row: number): Element | null {
    return this.slotOf(row)?.querySelector(`${Resources.subAgentStepSelector}[data-step="61"]`) ?? null;
  }

  public boxOf(part: Element | null | undefined): DOMRect {
    return part?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
  }

  public expectInView(box: DOMRect): void {
    const view = this.viewport()?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
    expect(box.top).toBeGreaterThanOrEqual(view.top - 0.5);
    expect(box.bottom).toBeLessThanOrEqual(view.bottom + 0.5);
  }

  public flashing(): Element[] {
    return [...this.element().querySelectorAll("nol-message.nol-message-flashing")];
  }

  public flashStartOf(index: number): number | null {
    const host = this.rowOf(index)?.querySelector("nol-teamrun-history-message");
    const message = this.host()
      .debugElement.queryAll(By.directive(HistoryMessageComponent))
      .find(t => t.nativeElement === host)
      ?.injector.get(HistoryMessageComponent);

    return message?.flashStart()?.getTime() ?? null;
  }

  public offsetOf(index: number): number | null {
    const row = this.rowOf(index);
    const view = this.viewport();

    return Object.isUndefined(row) || Object.isNull(view) ? null : row.getBoundingClientRect().top - view.getBoundingClientRect().top;
  }

  public insideOf(part: Element | null | undefined): number {
    return (part?.getBoundingClientRect().top ?? Number.NaN) - (this.viewport()?.getBoundingClientRect().top ?? Number.NaN);
  }

  public fromEnd(): number {
    return (this.viewport()?.scrollHeight ?? 0) - (this.viewport()?.scrollTop ?? 0) - (this.viewport()?.clientHeight ?? 0);
  }

  public async paintedAsync(change: () => Promise<void>, part: () => Element | null = () => null): Promise<PaintedFrames> {
    const places = new Set<number>();
    const heights: number[] = [];
    const rowHeights = new Map<string, number>();
    const resizedRows = new Set<string>();
    const add = (place: number, height: number): void => {
      for (const row of this.element().querySelectorAll(".nol-virtual-list-slot[data-nol-row]")) {
        const key = row.getAttribute("data-nol-row") ?? String.empty;
        const now = Math.round(row.getBoundingClientRect().height);
        if ((rowHeights.get(key) ?? now) !== now)
          resizedRows.add(key);
        rowHeights.set(key, now);
      }
      places.add(Math.round(place) || 0);
      if (heights.at(-1) !== Math.round(height))
        heights.push(Math.round(height));
    };
    const rowsOf = (): Element | null => this.viewport()?.querySelector(".nol-virtual-list-rows") ?? null;
    const placeOf = (rows: DOMRectReadOnly, shown: DOMRectReadOnly, view: DOMRectReadOnly): number => Object.isNull(part()) ? rows.bottom - view.bottom : shown.top - view.top;
    const now = (): void => {
      const view = this.viewport();
      const rows = rowsOf();
      if (Object.isNull(view) || Object.isNull(rows))
        return;
      const bounds = new DOMRect(view.getBoundingClientRect().left + view.clientLeft, view.getBoundingClientRect().top + view.clientTop, view.clientWidth, view.clientHeight);
      add(placeOf(rows.getBoundingClientRect(), (part() ?? rows).getBoundingClientRect(), bounds), rows.getBoundingClientRect().height);
    };
    const look = async (): Promise<void> => {
      const view = this.viewport();
      const rows = rowsOf();
      if (Object.isNull(view) || Object.isNull(rows))
        return;
      const shown = part() ?? rows;
      await new Promise<void>(resolve => {
        const seen = new IntersectionObserver(entries => {
          seen.disconnect();
          const rowsEntry = entries.find(t => t.target === rows);
          const shownEntry = entries.find(t => t.target === shown);
          if (!Object.isUndefined(rowsEntry) && !Object.isUndefined(shownEntry) && !Object.isNull(rowsEntry.rootBounds))
            add(placeOf(rowsEntry.boundingClientRect, shownEntry.boundingClientRect, rowsEntry.rootBounds), rowsEntry.boundingClientRect.height);
          resolve();
        }, { root: view });
        seen.observe(rows);
        seen.observe(shown);
      });
    };
    const tick = document.body.appendChild(document.createElement("div"));
    tick.style.cssText = "position: absolute; height: 1px; width: 1px";
    const observers: ResizeObserver[] = [];
    const observeFrame = (): void => {
      observers.pop()?.disconnect();
      const observer = new ResizeObserver(() => void look());
      observer.observe(tick);
      observers.push(observer);
      frame = requestAnimationFrame(observeFrame);
    };
    now();
    let frame = requestAnimationFrame(observeFrame);
    try {
      await change();
    } finally {
      cancelAnimationFrame(frame);
      observers.pop()?.disconnect();
      tick.remove();
    }
    await look();

    return new PaintedFrames([...places], heights, [...resizedRows]);
  }

  public shape(): string {
    return `${this.element().querySelectorAll("[data-nol-row]").length} ${this.viewport()?.scrollHeight} ${this.viewport()?.scrollTop}`;
  }

  public async settleAsync(): Promise<void> {
    for (; this.framesToOpen > 0 && !this.isDrawnWhole(); this.framesToOpen--)
      await HistoryView.renderedFrameAsync();
    this.framesToOpen = 0;
    await this.host().whenStable();
    let last = this.shape();
    for (let pass = 0; pass < 10; pass++) {
      await HistoryView.renderedFrameAsync();
      await this.host().whenStable();
      const now = this.shape();
      if (now === last)
        return;
      last = now;
    }
    throw new Error(`The feed still changed after 10 frames: ${last}.`);
  }

  public async decodedImageAsync(container: () => Element | null): Promise<HTMLImageElement> {
    const image = HistoryView.imageIn(container) ?? await new Promise<HTMLImageElement>(resolve => new MutationObserver((_, observer) => {
      const added = HistoryView.imageIn(container);
      if (Object.isNull(added))
        return;
      observer.disconnect();
      resolve(added);
    }).observe(this.element(), { childList: true, subtree: true }));
    await image.decode();

    return image;
  }

  public history(): HistoryComponent {
    const { componentInstance, debugElement } = this.host();
    return componentInstance instanceof HistoryComponent ? componentInstance
      : debugElement.query(By.directive(HistoryComponent)).injector.get(HistoryComponent);
  }

  public partRevealedAsync(): Promise<void> {
    const history = this.history();
    const reveal = history.revealPart.bind(history);

    return new Promise<void>(resolve => vi.spyOn(history, "revealPart").mockImplementation((index: number, part: Element) => {
      reveal(index, part);
      resolve();
    }));
  }

  public reads(): (number | null)[] {
    return this.pagesFrom(0).map(t => t.beforeSequence);
  }

  public pagesFrom(from: number): MessagePageParams[] {
    return this.context()
      .requests.slice(from)
      .filter(t => t.method === FakeWindowPartContext.qualify(MethodName.MessagePage))
      .map(t => MessagePageParams.fromJson(t.parameters));
  }

  public written(): string[][] {
    return this.context()
      .requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ReadingPositionSave))
      .map(t => ReadingPositionSaveParams.fromJson(t.parameters).positions.map(u => u.messageId));
  }

  public earliestShown(): number {
    return Math.min(...[...this.element().querySelectorAll(".nol-virtual-list-slot")]
      .map(t => /^Message (\d+)/.exec(t.querySelector(".nol-markdown-view")?.textContent?.trim() ?? "")?.[1])
      .filter(t => !Object.isUndefined(t))
      .map(Number));
  }

  public expectAtTop(index: number): void {
    expect(Math.abs(this.offsetOf(index) ?? Number.NaN)).toBeLessThan(1);
  }

  public list(): VirtualListComponent<Message> {
    const list = Required.of(this.element().querySelector("nol-virtual-list"));
    return Required.of(getDebugNode(list)).injector.get<VirtualListComponent<Message>>(VirtualListComponent);
  }

  public drawListFirst(): void {
    this.host().debugElement.query(By.directive(VirtualListComponent)).injector.get(ChangeDetectorRef).detectChanges();
  }

  public rowRevealedAsync(): Promise<void> {
    const shown = this.list();
    const reveal = shown.reveal.bind(shown);

    return new Promise<void>(resolve => vi.spyOn(shown, "reveal").mockImplementation((...args: Parameters<typeof reveal>) => {
      const result = reveal(...args);
      resolve();

      return result;
    }));
  }

  public trace(traced: Record<string, unknown> = this.list() as unknown as Record<string, unknown>): ListTrace {
    const trace = new ListTrace(traced, this.element());
    this.observers.push(trace.observer);

    return trace;
  }

  public observe(observer: MutationObserver, options: MutationObserverInit): void {
    observer.observe(this.element(), options);
    this.observers.push(observer);
  }

  public disconnect(): void {
    for (const observer of this.observers.splice(0))
      observer.disconnect();
  }

  public shownRows(): string {
    return [...this.element().querySelectorAll<HTMLElement>(".nol-virtual-list-slot")]
      .map(t => `${t.getAttribute("data-nol-row")}: ${JSON.stringify(t.querySelector(".nol-markdown-view")?.textContent?.trim().slice(0, 16) ?? null)}`)
      .join(", ");
  }

  public async openAsync(conversationId: string): Promise<void> {
    if (!this.store().loaded())
      await HistoryView.renderedFrameAsync();
    expect(this.store().loaded()).toBe(true);
    await this.store().selectConversation(conversationId);
    await this.host().whenStable();
    this.host().detectChanges();
    this.framesToOpen = HistoryView.openingFrames;
  }

  public async showAsync(conversationId: string): Promise<void> {
    this.host().componentRef.setInput("chatId", conversationId);
    await this.openAsync(conversationId);
  }

  private isDrawnWhole(): boolean {
    const view = this.viewport();
    return !Object.isNull(view) && view.querySelectorAll("[data-nol-row]").length === this.list().source().length();
  }

  private static imageIn(container: () => Element | null): HTMLImageElement | null {
    return container()?.querySelector<HTMLImageElement>(".nol-teamrun-image-frame img") ?? null;
  }
}
