/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IPageMessage } from "./interfaces/i-page-message.ts";
import type { IPageRequest } from "./interfaces/i-page-request.ts";
import type { IWatchedPage } from "./interfaces/i-watched-page.ts";

export class BrowserSessionRecord {
  private static readonly PAGE: string = "page";
  private static readonly CONTENT: string = "domcontentloaded";
  private static readonly LOAD: string = "load";
  private static readonly CONNECTED: string = "connected";
  private static readonly READY: string = "ready";
  private static readonly STEPS: readonly string[] = [BrowserSessionRecord.PAGE, BrowserSessionRecord.CONTENT, BrowserSessionRecord.LOAD, BrowserSessionRecord.CONNECTED, BrowserSessionRecord.READY];
  private static readonly KEPT: number = 40;
  private static readonly NO_REASON: string = "no reason given";
  private static readonly LINE_START: string = "\n  ";
  private static readonly TOKEN: RegExp = /(token=)[^&\s"'#]+/giu;
  private static readonly MASKED: string = "$1***";
  private static readonly NOT_CONNECTED: string = "connect";
  private static readonly NOT_READY: string = "become ready";

  private readonly started: number = performance.now();
  private readonly reached: Map<string, number> = new Map();
  private readonly pending: Set<IPageRequest> = new Set();
  private readonly notes: string[] = [];
  private firstFailure: string | undefined;
  private unwatch: (() => void) | null = null;

  // A diagnostic failure must never change what Vitest returns or what the browser provider sees.
  public static observe(action: () => unknown): void {
    try {
      const result = action();
      if (result instanceof Promise)
        void result.catch(() => undefined);
    } catch {
      return;
    }
  }

  public get settled(): boolean {
    return this.reached.has(BrowserSessionRecord.CONNECTED) && this.reached.has(BrowserSessionRecord.READY);
  }

  public connect(): void {
    this.mark(BrowserSessionRecord.CONNECTED);
  }

  public ready(): void {
    this.mark(BrowserSessionRecord.READY);
  }

  public watch(page: IWatchedPage): void {
    this.mark(BrowserSessionRecord.PAGE);
    const content = (): void => BrowserSessionRecord.observe(() => this.mark(BrowserSessionRecord.CONTENT));
    const load = (): void => BrowserSessionRecord.observe(() => this.mark(BrowserSessionRecord.LOAD));
    const request = (started: IPageRequest): void => void this.pending.add(started);
    const finished = (ended: IPageRequest): void => void this.pending.delete(ended);
    const failed = (ended: IPageRequest): void => BrowserSessionRecord.observe(() => {
      this.pending.delete(ended);
      this.note(`Request failed: ${ended.url()} (${ended.failure()?.errorText ?? BrowserSessionRecord.NO_REASON})`, true);
    });
    const message = (printed: IPageMessage): void => BrowserSessionRecord.observe(() => {
      const type = printed.type();
      this.note(`Console ${type}: ${printed.text()}`, type === "error");
    });
    const error = (thrown: Error): void => BrowserSessionRecord.observe(() => this.note(`Page error: ${thrown.message}`, true));
    this.unwatch = () => {
      BrowserSessionRecord.observe(() => page.off("domcontentloaded", content));
      BrowserSessionRecord.observe(() => page.off("load", load));
      BrowserSessionRecord.observe(() => page.off("request", request));
      BrowserSessionRecord.observe(() => page.off("requestfinished", finished));
      BrowserSessionRecord.observe(() => page.off("requestfailed", failed));
      BrowserSessionRecord.observe(() => page.off("console", message));
      BrowserSessionRecord.observe(() => page.off("pageerror", error));
    };
    BrowserSessionRecord.observe(() => page.on("domcontentloaded", content));
    BrowserSessionRecord.observe(() => page.on("load", load));
    BrowserSessionRecord.observe(() => page.on("request", request));
    BrowserSessionRecord.observe(() => page.on("requestfinished", finished));
    BrowserSessionRecord.observe(() => page.on("requestfailed", failed));
    BrowserSessionRecord.observe(() => page.on("console", message));
    BrowserSessionRecord.observe(() => page.on("pageerror", error));
  }

  public stop(): void {
    this.unwatch?.();
    this.unwatch = null;
    this.pending.clear();
    this.notes.length = 0;
    this.firstFailure = undefined;
  }

  public report(sessionId: string): string {
    const steps = BrowserSessionRecord.STEPS.map(step => {
      const time = this.reached.get(step);
      return Object.isUndefined(time) ? `${step} not reached` : `${step} at ${time} ms`;
    });
    const missing = this.reached.has(BrowserSessionRecord.CONNECTED) ? BrowserSessionRecord.NOT_READY : BrowserSessionRecord.NOT_CONNECTED;
    const loading = [...this.pending].map(t => `Still loading: ${t.url()}`);
    const shown = loading.slice(0, BrowserSessionRecord.KEPT);
    const more = loading.length > shown.length ? [`And ${loading.length - shown.length} more still loading.`] : [];
    const first = Object.isUndefined(this.firstFailure) || this.notes.includes(this.firstFailure) ? [] : [this.firstFailure];
    return [`Browser session ${sessionId} did not ${missing}: ${steps.join(", ")}.`, ...shown, ...more, ...first, ...this.notes]
      .join(BrowserSessionRecord.LINE_START).replace(BrowserSessionRecord.TOKEN, BrowserSessionRecord.MASKED);
  }

  private mark(step: string): void {
    if (!this.reached.has(step))
      this.reached.set(step, Math.round(performance.now() - this.started));
    if (this.settled)
      this.stop();
  }

  private note(text: string, isFailure: boolean): void {
    if (isFailure)
      this.firstFailure ??= text;
    this.notes.push(text);
    if (this.notes.length > BrowserSessionRecord.KEPT)
      this.notes.shift();
  }
}
