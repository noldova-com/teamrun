/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PreparedMessage } from "../models/prepared-message.js";

export interface IMessagePreparer extends Disposable {
  prepareAsync(json: string, signal: AbortSignal): Promise<PreparedMessage>;
}
