/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FilesNotPutBack } from "@noldova/teamrun.protocol";

export class KeptFolder {
  public readonly identity: string;
  public readonly files: FilesNotPutBack;
  public readonly version: string;

  public constructor(identity: string, files: FilesNotPutBack, version: string) {
    this.identity = identity;
    this.files = files;
    this.version = version;
  }
}
