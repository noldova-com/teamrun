/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WebViewEvent, WebViewEventKind, WebViewFailureKind, type WebViewInfo } from "@noldova/desktop.protocol";
import { type IModuleLog, type IRuntimeWebViews, WebViewFailureException } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { PageEventName } from "@noldova/teamrun.protocol";

import type { IPagesClock } from "../../interfaces/pages/i-pages-clock.js";
import { PageCheck } from "./page-check.js";
import { PagesResources } from "./pages-resources.js";

export class PagePing {
  private readonly views: () => IRuntimeWebViews;
  private readonly documents: readonly string[];
  private readonly clock: IPagesClock;
  private readonly sendAsync: (event: PageEventName, pageId: string) => Promise<boolean>;
  private readonly log: IModuleLog;
  private readonly checks: Map<string, PageCheck> = new Map<string, PageCheck>();
  private readonly stopped: Set<string> = new Set<string>();
  private readonly releases: (() => void)[] = [];
  private readonly stop: AbortController = new AbortController();
  private running: Promise<void> | null = null;

  public constructor(views: () => IRuntimeWebViews, documents: readonly string[], clock: IPagesClock,
    sendAsync: (event: PageEventName, pageId: string) => Promise<boolean>, log: IModuleLog) {
    this.views = views;
    this.documents = documents;
    this.clock = clock;
    this.sendAsync = sendAsync;
    this.log = log;
  }

  public start(): void {
    this.releases.push(this.views().onViewEvent(t => this.onViewEvent(t)));
    this.running ??= this.runAsync();
  }

  public async closeAsync(): Promise<void> {
    this.releases.splice(0).forEach(t => t());
    this.stop.abort();
    await this.running;
  }

  private async runAsync(): Promise<void> {
    while (!this.stop.signal.aborted) {
      try {
        await this.clock.delayAsync(PagesResources.pingIntervalMilliseconds, this.stop.signal);
      }
      catch {
        return;
      }
      await this.pingAllAsync();
    }
  }

  private onViewEvent(event: WebViewEvent): void {
    if (event.kind === WebViewEventKind.Opened)
      this.checkOf(event.view);
    else if (event.kind === WebViewEventKind.State) {
      const details = JsonReader.fromValue(event.details);
      this.checkOf(event.view).report(details.readString(PagesResources.addressField), details.readBoolean(PagesResources.isLoadingField), this.clock.now());
    }
  }

  private checkOf(id: string): PageCheck {
    const check = this.checks.get(id) ?? new PageCheck(this.clock.now());
    this.checks.set(id, check);
    return check;
  }

  private async pingAllAsync(): Promise<void> {
    let views: readonly WebViewInfo[];
    try {
      views = this.views().list().filter(t => this.documents.includes(t.pane.name.text));
    }
    catch (error) {
      this.log.write(PagesResources.formatPingNotListed(PagesResources.formatFailureKind(error)));
      return;
    }
    for (const id of [...this.checks.keys()].filter(t => !views.some(u => u.id === t)))
      this.checks.delete(id);
    for (const pageId of [...this.stopped].filter(t => !views.some(u => u.pane.instance === t)))
      this.stopped.delete(pageId);
    const now = this.clock.now();
    await Promise.all(views.filter(t => this.checkOf(t.id).isDue(now)).map(t => this.pingAsync(t, views)));
  }

  private async pingAsync(view: WebViewInfo, views: readonly WebViewInfo[]): Promise<void> {
    const check = this.checkOf(view.id);
    const loads = check.loads;
    try {
      await this.views().relay.sendAsync(view.id, PagesResources.pingMethod, { [PagesResources.expressionParameter]: PagesResources.pingExpression },
        PagesResources.pingTimeoutMilliseconds);
    }
    catch (error) {
      const kind = error instanceof WebViewFailureException ? error.failure.kind : null;
      if (kind === WebViewFailureKind.Crashed)
        check.answer(this.clock.now());
      else if (kind === WebViewFailureKind.TimedOut && check.loads === loads)
        await this.missAsync(view, check);
      return;
    }
    await this.answerAsync(view, check, views);
  }

  private async missAsync(view: WebViewInfo, check: PageCheck): Promise<void> {
    const pageId = view.pane.instance;
    const now = this.clock.now();
    if (Object.isNull(pageId) || !check.miss(now))
      return;
    this.log.write(PagesResources.formatPingMissed(check.ageAt(now), check.isLoaded));
    this.stopped.add(pageId);
    await this.sendAsync(PageEventName.PageStopped, pageId);
  }

  private async answerAsync(view: WebViewInfo, check: PageCheck, views: readonly WebViewInfo[]): Promise<void> {
    const pageId = view.pane.instance;
    const silence = check.answer(this.clock.now());
    if (!Object.isNull(silence))
      this.log.write(PagesResources.formatPingAnswered(silence));
    if (Object.isNull(pageId) || !this.stopped.has(pageId) || views.some(t => t.pane.instance === pageId && this.checkOf(t.id).isStuck))
      return;
    this.stopped.delete(pageId);
    if (!await this.sendAsync(PageEventName.PageAnswered, pageId))
      this.stopped.add(pageId);
  }
}
