/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { LocalContentPart } from "../../models/local-content-part.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";

export class LocalRepeats {
  private last: string | null = null;
  private times: number = 0;

  public add(calls: readonly LocalToolCall[], outputs: readonly string[], images: readonly LocalContentPart[]): number {
    const step = JSON.stringify([calls.map(t => [t.name, t.arguments]), outputs, images.map(t => t.imageUrl)]);
    this.times = step === this.last ? this.times + 1 : 1;
    this.last = step;
    return this.times;
  }
}
