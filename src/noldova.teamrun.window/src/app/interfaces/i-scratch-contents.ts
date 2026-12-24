/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatScratch, ChatScratchCleanResult } from "@noldova/teamrun.protocol";

import type { ConfirmRequest } from "../models/confirm-request";
import type { ScratchRow } from "../models/scratch-row";

export interface IScratchContents {
  readonly title: string;
  readonly explanation: string;
  readAsync(signal: AbortSignal): Promise<ChatScratch>;
  measureAsync(name: string, signal: AbortSignal): Promise<number>;
  cleanAsync(names: readonly string[]): Promise<ChatScratchCleanResult>;
  questionOf(rows: readonly ScratchRow[], isAll: boolean): ConfirmRequest;
}
