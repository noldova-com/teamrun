/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type { ChatIdParams, Draft, DraftDiscardParams, DraftReadParams, DraftSaveParams, DraftState } from "@noldova/teamrun.protocol";

export interface IDraftsService {
  saveAsync(params: DraftSaveParams): Promise<Draft>;
  readAsync(params: ChatIdParams, transaction?: SqlTransaction): Promise<Draft | null>;
  readStateAsync(params: DraftReadParams): Promise<DraftState>;
  discardAsync(params: DraftDiscardParams): Promise<DraftState>;
  forgetAsync(chatId: string, transaction?: SqlTransaction): Promise<void>;
  removeFiles(chatId: string): void;
  removeChatFiles(chatId: string): void;
  removeSentFiles(chatId: string, paths: readonly string[]): void;
}
