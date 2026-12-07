/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageSendParams } from "@noldova/teamrun.protocol";

export interface IRaisedModeRefuser {
  refuseRaisedModeAsync(params: MessageSendParams): Promise<void>;
}
