/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "@noldova/teamrun.protocol";

export class StepString {
  public readonly clipLength: number;
  public readonly least: number;
  public readonly length: number;
  public readonly wireLength: number;

  public constructor(length: number, wireLength: number, least: number, clipLength: number) {
    this.clipLength = clipLength;
    this.least = least;
    this.length = length;
    this.wireLength = wireLength;
  }

  public savedAt(preview: number): number {
    const kept = Math.max(preview, this.least);
    return this.length <= Math.max(kept, Resources.contentShortPreviewLength) ? 0
      : Math.floor((this.length - kept) * this.wireLength / this.length) - this.clipLength;
  }
}
