/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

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

  public get difference(): number {
    const medians = [...this.builds.values()].filter(t => t.isReached).map(t => t.median);
    return medians.length < 2 ? 0 : Math.max(...medians) - Math.min(...medians);
  }

  public isClearlySlowerThan(earlier: OpeningBuilds): boolean {
    return this.all.isClearlySlowerThan(earlier.all) && this.all.median - earlier.all.median > Math.max(this.difference, earlier.difference);
  }

  public toString(): string {
    return String(this.all);
  }
}
