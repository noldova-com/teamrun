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
    const moment = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0), Number(match[6] ?? 0));
    return new DatedVersion(text, moment, String(match[7]));
  }

  public compareTo(other: DatedVersion): number {
    if (this.moment !== other.moment)
      return Math.sign(this.moment - other.moment);
    return this.commit === other.commit ? 0 : this.commit < other.commit ? -1 : 1;
  }
}
