/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

export class SearchedText {
  public readonly pattern: RegExp;
  public readonly mark: JsonValue;

  public constructor(pattern: RegExp, mark: JsonValue) {
    this.pattern = pattern;
    this.mark = mark;
  }

  public isLostIn(short: string, whole: string): boolean {
    return !this.pattern.test(short) && this.pattern.test(whole);
  }
}
