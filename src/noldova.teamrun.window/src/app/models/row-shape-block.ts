/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageShape } from "@noldova/teamrun.protocol";

export class RowShapeBlock {
  public readonly shapes: readonly MessageShape[];
  public readonly end: number;

  public constructor(shapes: readonly MessageShape[], end: number) {
    this.shapes = shapes;
    this.end = end;
  }
}
