/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CompactMessage {
  public readonly json: string;
  public readonly storedLength: number | null;

  public constructor(json: string, storedLength: number | null = null) {
    this.json = json;
    this.storedLength = storedLength;
  }
}
