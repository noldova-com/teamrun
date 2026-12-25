/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpeningChanges {
  private readonly counts: number[] = [];

  public add(count: number): void {
    this.counts.push(count);
  }

  public get median(): number {
    const sorted = this.counts.toSorted((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 0;
  }

  public isMoreThan(earlier: OpeningChanges): boolean {
    return this.median > earlier.median;
  }

  public toString(): string {
    return `${this.median} (${Math.max(0, ...this.counts)})`;
  }
}
