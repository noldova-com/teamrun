/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";

import type { CopiedPart } from "../models/copied-part";

export interface ICopiedLine {
  readonly copiedParts: Signal<readonly (CopiedPart | string)[]>;
}
