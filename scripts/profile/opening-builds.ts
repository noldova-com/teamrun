/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { OpeningTimes } from "./opening-times.ts";

export class OpeningBuilds {
  public static readonly NUMBERS: readonly number[] = [1, 2];

  private readonly all: OpeningTimes = new OpeningTimes();
  private readonly builds: ReadonlyMap<number, OpeningTimes> = new Map(OpeningBuilds.NUMBERS.map((t): [number, OpeningTimes] => [t, new OpeningTimes()]));

  public add(build: number, milliseconds: number | null): void {
    this.all.add(milliseconds);
    this.builds.get(build)?.add(milliseconds);
  }

  public get isReached(): boolean {
    return this.all.isReached;
  }

  public get difference(): number | null {
    const builds = [...this.builds.values()];
    if (!builds.every(t => t.isReached))
      return null;
    const medians = builds.map(t => t.median);
    return Math.max(...medians) - Math.min(...medians);
  }

  public isClearlySlowerThan(earlier: OpeningBuilds): boolean {
    if (!this.all.isClearlySlowerThan(earlier.all))
      return false;
    if (!this.isReached)
      return true;
    const [own, others] = [this.difference, earlier.difference];
    return !Object.isNull(own) && !Object.isNull(others) && this.all.median - earlier.all.median > Math.max(own, others);
  }

  public isUndecidedAgainst(earlier: OpeningBuilds): boolean {
    return this.isReached && this.all.isClearlySlowerThan(earlier.all) && [this, earlier].some(t => Object.isNull(t.difference));
  }

  public toString(): string {
    return String(this.all);
  }
}
