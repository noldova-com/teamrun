/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TeammateFallback } from "./teammate-fallback.js";

export class SustainList {
  public readonly entries: readonly TeammateFallback[];
  public readonly resetsSoonestFirst: boolean;

  public constructor(entries: readonly TeammateFallback[], resetsSoonestFirst: boolean) {
    this.entries = entries;
    this.resetsSoonestFirst = resetsSoonestFirst;
  }
}
