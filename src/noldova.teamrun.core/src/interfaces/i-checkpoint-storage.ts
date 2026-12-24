/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DeleteFolderResult, DeleteStorageRequest, StorageList } from "@noldova/checkpoints.protocol";

export interface ICheckpointStorage {
  storageAsync(signal?: AbortSignal): Promise<StorageList>;
  deleteStorageAsync(request: DeleteStorageRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
}
