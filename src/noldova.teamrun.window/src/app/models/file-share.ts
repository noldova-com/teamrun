/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ImageDimensions } from "./image-dimensions";

export class FileShare {
  private readonly discard: () => void;
  private released: boolean = false;

  public readonly address: string;
  public readonly shownSize: ImageDimensions | null;

  public constructor(address: string, discard: () => void, shownSize: ImageDimensions | null = null) {
    this.address = address;
    this.shownSize = shownSize;
    this.discard = discard;
  }

  public release(): void {
    if (this.released)
      return;
    this.released = true;
    this.discard();
  }
}
