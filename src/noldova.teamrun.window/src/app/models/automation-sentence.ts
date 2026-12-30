/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class AutomationSentence {
  public readonly opening: string;
  public readonly when: string;
  public readonly who: string;

  public constructor(opening: string, when: string, who: string) {
    this.opening = opening;
    this.when = when;
    this.who = who;
  }
}
