/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat } from "@noldova/teamrun.protocol";

export interface IChatLookup {
  findAsync(chatId: string): Promise<Chat | null>;
}
