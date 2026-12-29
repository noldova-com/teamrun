/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AnsweredFlag } from "@noldova/teamrun.protocol";

export class AnsweredText {
  public readonly text: string;
  public readonly flags: readonly AnsweredFlag[];

  public constructor(text: string, flags: readonly AnsweredFlag[]) {
    this.text = text;
    this.flags = flags;
  }
}
