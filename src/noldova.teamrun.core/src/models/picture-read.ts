/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ShownSize } from "@noldova/teamrun.protocol";

export class PictureRead {
  public static readonly missing: PictureRead = new PictureRead(false, null);
  public static readonly unread: PictureRead = new PictureRead(true, null);

  public readonly isFound: boolean;
  public readonly size: ShownSize | null;

  public constructor(isFound: boolean, size: ShownSize | null) {
    this.isFound = isFound;
    this.size = size;
  }
}
