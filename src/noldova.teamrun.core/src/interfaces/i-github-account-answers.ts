/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Chat } from "@noldova/teamrun.protocol";

export interface IGitHubAccountAnswers {
  findAsync(chatId: string, transaction?: SqlTransaction): Promise<Chat | null>;
  setGitHubAccountAnswerAsync(chatId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Chat>;
}
