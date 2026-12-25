/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatScratchCleanResult, UnusedCheckpoints, UnusedCheckpointsDeleteParams, UnusedCheckpointsDeleteResult,
  UnusedCheckpointsFinishParams, UnusedCheckpointsFinishResult, UnusedFiles, UnusedFilesCleanParams, UnusedFilesParams } from "@noldova/teamrun.protocol";

export interface IUnusedFilesService {
  readAsync(params: UnusedFilesParams, signal?: AbortSignal): Promise<UnusedFiles>;
  cleanAsync(params: UnusedFilesCleanParams): Promise<ChatScratchCleanResult>;
  listCheckpointsAsync(signal?: AbortSignal): Promise<readonly UnusedCheckpoints[]>;
  finishCheckpointsAsync(params: UnusedCheckpointsFinishParams): Promise<UnusedCheckpointsFinishResult>;
  deleteCheckpointsAsync(params: UnusedCheckpointsDeleteParams): Promise<UnusedCheckpointsDeleteResult>;
}
