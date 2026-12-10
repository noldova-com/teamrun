/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StatusToneCase {
  public readonly name: string;
  public readonly tone: string;

  public constructor(name: string, tone: string) {
    this.name = name;
    this.tone = tone;
  }
}
