/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class DatedVersion {
  public readonly text: string;
  private readonly moment: number;
  private readonly commit: string;

  private constructor(text: string, moment: number, commit: string) {
    this.text = text;
    this.moment = moment;
    this.commit = commit;
  }

  public static tryParse(text: string): DatedVersion | null {
    const match = Resources.datedVersionPattern.exec(text);
    if (Object.isNull(match))
      return null;
    const named = [match[2], match[3], match[4] ?? 0, match[5] ?? 0, match[6] ?? 0].map(Number);
    const date = new Date(0);
    date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    date.setUTCHours(Number(match[4] ?? 0), Number(match[5] ?? 0), Number(match[6] ?? 0));
    const read = [date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()];
    return read.every((t, i) => t === named[i]) ? new DatedVersion(text, date.getTime(), String(match[7])) : null;
  }

  public compareTo(other: DatedVersion): number {
    if (this.moment !== other.moment)
      return Math.sign(this.moment - other.moment);
    return this.commit === other.commit ? 0 : this.commit < other.commit ? -1 : 1;
  }
}
