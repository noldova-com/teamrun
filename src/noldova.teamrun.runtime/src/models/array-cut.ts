/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { ContentClip } from "@noldova/teamrun.protocol";

export class ArrayCut {
  public readonly clip: ContentClip;
  public readonly array: readonly JsonValue[];

  public constructor(clip: ContentClip, array: readonly JsonValue[]) {
    this.clip = clip;
    this.array = array;
  }
}
