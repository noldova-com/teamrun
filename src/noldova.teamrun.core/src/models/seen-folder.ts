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
}
