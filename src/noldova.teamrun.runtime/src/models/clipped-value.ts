/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ContentClip } from "@noldova/teamrun.protocol";

export class ClippedValue {
  public readonly detail: number;
  public readonly clip: ContentClip;
  public readonly value: string;
  public readonly wireLength: number;

  public constructor(detail: number, clip: ContentClip, value: string, wireLength: number) {
    this.detail = detail;
    this.clip = clip;
    this.value = value;
    this.wireLength = wireLength;
  }
}
