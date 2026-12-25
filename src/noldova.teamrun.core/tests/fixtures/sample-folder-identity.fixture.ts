/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IFolderIdentity } from "@noldova/teamrun.core";

export class SampleFolderIdentity implements IFolderIdentity {
  public readonly ino: bigint;
  public readonly birthtimeNs: bigint;

  public constructor(ino: bigint, birthtimeNs: bigint) {
    this.ino = ino;
    this.birthtimeNs = birthtimeNs;
  }
}
