/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class OutsidePackage {
  private static readonly NUMBERS: RegExp = /\d+/gu;
  private static readonly PRERELEASE: string = "-";

  public readonly name: string;
  public readonly pinned: string;
  public readonly newest: string;
  public readonly hold: string | null;

  public constructor(name: string, pinned: string, newest: string, hold: string | null) {
    this.name = name;
    this.pinned = pinned;
    this.newest = newest;
    this.hold = hold;
  }

  private static numbers(version: string): readonly number[] {
    const [release = version] = version.split(OutsidePackage.PRERELEASE);
    return [...release.matchAll(OutsidePackage.NUMBERS)].map(t => Number(t[0]));
  }

  public get isBehind(): boolean {
    const pinned = OutsidePackage.numbers(this.pinned);
    const newest = OutsidePackage.numbers(this.newest);
    const index = newest.findIndex((t, i) => t !== (pinned[i] ?? 0));
    return index >= 0 && (newest[index] ?? 0) > (pinned[index] ?? 0);
  }

  public toRow(): string {
    return `| \`${this.name}\` | ${this.pinned} | ${this.newest} |${Object.isNull(this.hold) ? "" : ` ${this.hold} |`}`;
  }
}
