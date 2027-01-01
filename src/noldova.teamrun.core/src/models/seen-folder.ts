/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilesNotPutBack } from "@noldova/teamrun.protocol";

export class SeenFolder {
  public readonly files: FilesNotPutBack;
  public readonly path: string;
  public readonly mark: string;

  public constructor(files: FilesNotPutBack, path: string, mark: string) {
    this.files = files;
    this.path = path;
    this.mark = mark;
  }

  public equals(other: SeenFolder): boolean {
    return this.files.folder === other.files.folder && this.path === other.path && this.mark === other.mark;
  }

  public covers(files: FilesNotPutBack): boolean {
    return !files.isInPlace && this.files.folder === files.folder && files.paths.every(t => this.files.paths.includes(t));
  }
}
