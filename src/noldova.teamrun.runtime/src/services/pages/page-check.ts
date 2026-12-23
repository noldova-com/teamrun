/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PagesResources } from "./pages-resources.js";

export class PageCheck {
  private readonly openedAt: number;
  private startedAt: number;
  private page: string = String.empty;
  private isLoading: boolean = false;
  private missedAt: number | null = null;
  private isReported: boolean = false;
  private loaded: boolean = false;
  private loadCount: number = 0;

  public constructor(now: number) {
    this.openedAt = now;
    this.startedAt = now;
  }

  public get isLoaded(): boolean {
    return this.loaded;
  }

  public get loads(): number {
    return this.loadCount;
  }

  public get isStuck(): boolean {
    return !Object.isNull(this.missedAt);
  }

  public report(address: string, isLoading: boolean, now: number): void {
    const page = address.split(PagesResources.fragmentMark, 1).join(String.empty);
    if (isLoading && (!this.isLoading || page !== this.page)) {
      this.startedAt = now;
      this.loaded = false;
      this.isReported = false;
      this.loadCount += 1;
    }
    else if (!isLoading)
      this.loaded = page !== String.empty && page !== PagesResources.blankPage;
    this.isLoading = isLoading;
    this.page = page;
  }

  public isDue(now: number): boolean {
    return this.loaded || now - this.startedAt >= PagesResources.openingLimitMilliseconds;
  }

  public miss(now: number): boolean {
    if (this.isReported)
      return false;
    this.isReported = true;
    this.missedAt ??= now;
    return true;
  }

  public answer(now: number): number | null {
    const missedAt = this.missedAt;
    this.missedAt = null;
    this.isReported = false;
    return Object.isNull(missedAt) ? null : now - missedAt;
  }

  public ageAt(now: number): number {
    return now - this.openedAt;
  }
}
