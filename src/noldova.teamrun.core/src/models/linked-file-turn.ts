/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { LinkedFile } from "@noldova/teamrun.protocol";

export class LinkedFileTurn {
  public read: Promise<LinkedFile | null> | null = null;
  public isLate: boolean = false;
}
