/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class DocsEdge {
  public readonly side: string;
  public readonly space: number;

  public constructor(side: string, space: number) {
    this.side = side;
    this.space = space;
  }
}
