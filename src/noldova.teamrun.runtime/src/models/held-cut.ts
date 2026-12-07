/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { ContentClip } from "@noldova/teamrun.protocol";

export class HeldCut {
  public readonly clip: ContentClip;
  public readonly entry: JsonValue;
  public readonly length: number;

  public constructor(clip: ContentClip, entry: JsonValue, length: number) {
    this.clip = clip;
    this.entry = entry;
    this.length = length;
  }
}
