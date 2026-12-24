/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class SentShape {
  public constructor(public readonly name: string, public readonly next: string, public readonly words: string, public readonly width: string = "900px",
    public readonly size: string = String.empty) {}
}
