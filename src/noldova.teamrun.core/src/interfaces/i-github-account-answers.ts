/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { Conversation } from "@noldova/teamrun.protocol";

export interface IGitHubAccountAnswers {
  findAsync(conversationId: string, transaction?: SqlTransaction): Promise<Conversation | null>;
  setGitHubAccountAnswerAsync(conversationId: string, login: string, isAllowed: boolean, transaction?: SqlTransaction): Promise<Conversation>;
}
