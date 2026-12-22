/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatIdParams, ChatScratch, ChatScratchCleanParams, ChatScratchCleanResult, ChatScratchMeasureParams,
  ChatScratchSize } from "@noldova/teamrun.protocol";

export interface IChatScratchService {
  listAsync(signal?: AbortSignal): Promise<readonly ChatScratchSize[]>;
  findLastUseAsync(chatId: string): Promise<string | null>;
  isInUseAsync(chatId: string): Promise<boolean>;
  readAsync(params: ChatIdParams): Promise<ChatScratch>;
  measureAsync(params: ChatScratchMeasureParams, signal?: AbortSignal): Promise<number>;
  cleanAsync(params: ChatScratchCleanParams): Promise<ChatScratchCleanResult>;
}
