/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ScratchTrashOutcome } from "../enums/scratch-trash-outcome.js";

export interface IScratchTrash {
  moveAsync(folder: string, name: string): Promise<ScratchTrashOutcome>;
}
