/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CheckpointsService } from "@noldova/checkpoints/runtime";
import { CaptureMode, CaptureOutcome, type CaptureRequest, CaptureResult, Checkpoint, CompareOutcome, CompareResult,
  type FilesNotPutBackEvent } from "@noldova/checkpoints.protocol";
import { Guid } from "@noldova/teamrun.core";

export class SampleCheckpoints extends CheckpointsService {
  public readonly listeners: Set<(event: FilesNotPutBackEvent) => void | Promise<void>> = new Set();

  public static services(): ReadonlyMap<string, object> {
    return new Map([["checkpoints.service", new SampleCheckpoints()]]);
  }

  public captureAsync(request: CaptureRequest): Promise<CaptureResult> {
    const checkpoint = new Checkpoint(Guid.createVersion7().toString(), new Date(), CaptureMode.EveryFile, request.label, []);
    return Promise.resolve(new CaptureResult(CaptureOutcome.Captured, checkpoint, null, null));
  }

  public compareAsync(): Promise<CompareResult> {
    return Promise.resolve(new CompareResult(CompareOutcome.Compared, []));
  }

  public deleteFolderAsync(): Promise<never> {
    throw new Error("An update sample does not use deleteFolderAsync.");
  }

  public deleteStorageAsync(): Promise<never> {
    throw new Error("An update sample does not use deleteStorageAsync.");
  }

  public finishRestoreAsync(): Promise<never> {
    throw new Error("An update sample does not use finishRestoreAsync.");
  }

  public listAsync(): Promise<never> {
    throw new Error("An update sample does not use listAsync.");
  }

  public onFilesNotPutBack(listener: (event: FilesNotPutBackEvent) => void | Promise<void>): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  public previewRestoreAsync(): Promise<never> {
    throw new Error("An update sample does not use previewRestoreAsync.");
  }

  public readAsync(): Promise<never> {
    throw new Error("An update sample does not use readAsync.");
  }

  public releaseFolderAsync(): Promise<never> {
    throw new Error("An update sample does not use releaseFolderAsync.");
  }

  public restoreAsync(): Promise<never> {
    throw new Error("An update sample does not use restoreAsync.");
  }

  public storageAsync(): Promise<never> {
    throw new Error("An update sample does not use storageAsync.");
  }
}
