/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WaitingShapesCase {
  public readonly name: string;
  public readonly isUrgent: boolean;
  public readonly shapes: readonly string[];

  public constructor(name: string, isUrgent: boolean, shapes: readonly string[]) {
    this.name = name;
    this.isUrgent = isUrgent;
    this.shapes = shapes;
  }
}
