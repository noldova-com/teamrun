/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DeleteFolderRequest, DeleteFolderResult, DeleteStorageRequest, FinishRestoreRequest, FinishRestoreResult,
  StorageList } from "@noldova/checkpoints.protocol";

export interface ICheckpointStorage {
  storageAsync(signal?: AbortSignal): Promise<StorageList>;
  finishRestoreAsync(request: FinishRestoreRequest, signal?: AbortSignal): Promise<FinishRestoreResult>;
  deleteFolderAsync(request: DeleteFolderRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
  deleteStorageAsync(request: DeleteStorageRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
}
