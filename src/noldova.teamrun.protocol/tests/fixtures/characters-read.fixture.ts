/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class CharactersRead {
  public static countOf(work: () => void): number {
    const { indexOf, lastIndexOf, includes, normalize, toLowerCase } = String.prototype;
    const { exec } = RegExp.prototype;
    const holds = Array.prototype.includes;
    let count = 0;
    try {
      String.prototype.indexOf = function (this: string, sought: string, from: number = 0): number {
        const found = indexOf.call(this, sought, from);
        count += found < 0 ? this.length - from : found - from + 1;
        return found;
      };
      String.prototype.lastIndexOf = function (this: string, sought: string, from: number = this.length): number {
        const found = lastIndexOf.call(this, sought, from);
        count += from - found;
        return found;
      };
      String.prototype.includes = function (this: string, sought: string, from: number = 0): boolean {
        return this.indexOf(sought, from) >= 0;
      };
      String.prototype.normalize = function (this: string, form?: string): string {
        count += this.length;
        return normalize.call(this, form);
      };
      String.prototype.toLowerCase = function (this: string): string {
        count += this.length;
        return toLowerCase.call(this);
      };
      RegExp.prototype.exec = function (this: RegExp, text: string): RegExpExecArray | null {
        const from = this.global || this.sticky ? this.lastIndex : 0;
        const match = exec.call(this, text);
        if (!Object.isNull(match))
          count += match.index - from + match[0].length;
        else
          count += this.sticky ? 1 : text.length - from;
        return match;
      };
      Array.prototype.includes = function (this: unknown[], sought: unknown, from?: number): boolean {
        count++;
        return holds.call(this, sought, from);
      };
      work();
    }
    finally {
      Object.assign(String.prototype, { indexOf, lastIndexOf, includes, normalize, toLowerCase });
      RegExp.prototype.exec = exec;
      Array.prototype.includes = holds;
    }
    return count;
  }
}
