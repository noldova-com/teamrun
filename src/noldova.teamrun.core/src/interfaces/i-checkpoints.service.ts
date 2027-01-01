/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { CaptureRequest, CaptureResult, CheckpointList, CompareRequest, CompareResult, DeleteFolderRequest, DeleteFolderResult, DeleteStorageRequest,
  ListRequest, PreviewRequest, PreviewResult, ReadRequest, ReadResult, ReleaseFolderRequest, RestoreRequest, RestoreResult } from "@noldova/checkpoints.protocol";

export interface ICheckpointsService {
  captureAsync(request: CaptureRequest, signal?: AbortSignal): Promise<CaptureResult>;
  compareAsync(request: CompareRequest, signal?: AbortSignal): Promise<CompareResult>;
  readAsync(request: ReadRequest, signal?: AbortSignal): Promise<ReadResult>;
  previewRestoreAsync(request: PreviewRequest, signal?: AbortSignal): Promise<PreviewResult>;
  restoreAsync(request: RestoreRequest, signal?: AbortSignal): Promise<RestoreResult>;
  deleteFolderAsync(request: DeleteFolderRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
  deleteStorageAsync(request: DeleteStorageRequest, signal?: AbortSignal): Promise<DeleteFolderResult>;
  listAsync(request: ListRequest, signal?: AbortSignal): Promise<CheckpointList>;
  releaseFolderAsync(request: ReleaseFolderRequest, signal?: AbortSignal): Promise<void>;
}
