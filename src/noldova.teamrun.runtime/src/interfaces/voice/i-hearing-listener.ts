/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Understood } from "../../models/voice/understood.js";

export interface IHearingListener {
  heard(words: Understood, isEnd: boolean): void;
  failed(reason: string): void;
}
