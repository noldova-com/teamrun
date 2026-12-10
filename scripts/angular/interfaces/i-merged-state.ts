/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMergedBlobs } from "./i-merged-blobs.ts";

export interface IMergedState {
  readonly blobs: IMergedBlobs;
}
