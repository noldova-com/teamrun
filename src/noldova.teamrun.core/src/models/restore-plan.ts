/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RestorePlan {
  public readonly checkpoint: string;
  public readonly files: readonly string[] | null;
  public readonly wholeFolderReason: string | null;

  public constructor(checkpoint: string, files: readonly string[] | null, wholeFolderReason: string | null) {
    this.checkpoint = checkpoint;
    this.files = files;
    this.wholeFolderReason = wholeFolderReason;
  }
}
