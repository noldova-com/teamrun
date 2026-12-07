/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { ContentClip } from "@noldova/teamrun.protocol";

export class ContentCut {
  public readonly clip: ContentClip;
  public readonly value: readonly JsonValue[] | JsonObject;
  public readonly length: number;
  public readonly sizes: readonly number[];

  public constructor(clip: ContentClip, value: readonly JsonValue[] | JsonObject, length: number, sizes: readonly number[]) {
    this.clip = clip;
    this.value = value;
    this.length = length;
    this.sizes = sizes;
  }
}
