/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ResetChoice } from "./reset-choice";

export class ResetOffer {
  public readonly text: string;
  public readonly next: ResetChoice | null;
  public readonly choices: readonly ResetChoice[];
  public readonly more: string | null;

  public constructor(text: string, next: ResetChoice | null, choices: readonly ResetChoice[] = [], more: string | null = null) {
    this.text = text;
    this.next = next;
    this.choices = choices;
    this.more = more;
  }
}
