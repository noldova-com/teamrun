/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { SizedSpec } from "./sized-spec.ts";

export class AngularPart {
  public static readonly MOST_PARTS: number = 8;

  private static readonly SEPARATOR: string = "/";
  private static readonly COUNT: RegExp = /^[1-9]\d*$/u;
  private static readonly FEWEST_PARTS: number = 2;

  public readonly part: number;
  public readonly parts: number;

  private constructor(part: number, parts: number) {
    this.part = part;
    this.parts = parts;
  }

  public get label(): string {
    return `${this.part}${AngularPart.SEPARATOR}${this.parts}`;
  }

  public get isFirst(): boolean {
    return this.part === 1;
  }

  public static parse(text: string): AngularPart | null {
    const numbers = text.split(AngularPart.SEPARATOR);
    if (numbers.length !== 2 || numbers.some(t => !AngularPart.COUNT.test(t)))
      return null;
    const part = Number(numbers[0]);
    const parts = Number(numbers[1]);
    return parts >= AngularPart.FEWEST_PARTS && parts <= AngularPart.MOST_PARTS && part <= parts ? new AngularPart(part, parts) : null;
  }

  public select(specs: readonly SizedSpec[]): readonly string[] {
    const loads = Array.from({ length: this.parts }, () => 0);
    const chosen: string[] = [];
    for (const spec of [...specs].sort((a, b) => b.size - a.size || a.name.localeCompare(b.name))) {
      const lightest = loads.indexOf(Math.min(...loads));
      loads[lightest] = Number(loads[lightest]) + spec.size;
      if (lightest === this.part - 1)
        chosen.push(spec.name);
    }
    return chosen.sort();
  }
}
