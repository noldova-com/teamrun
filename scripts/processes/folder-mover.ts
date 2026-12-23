/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rename } from "node:fs/promises";

export class FolderMover {
  public async moveAsync(from: string, to: string): Promise<void> {
    await rename(from, to);
  }
}
