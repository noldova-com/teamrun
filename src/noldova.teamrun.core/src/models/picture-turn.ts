/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LinkedFileTurn } from "./linked-file-turn.js";

export class PictureTurn extends LinkedFileTurn {
  public readonly ended: PromiseWithResolvers<void> = Promise.withResolvers<void>();
}
