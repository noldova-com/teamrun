/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepsOpenCase {
  public readonly name: string;
  public readonly isOpen: boolean;
  public readonly distance: number;

  public constructor(name: string, isOpen: boolean, distance: number = 0) {
    this.name = name;
    this.isOpen = isOpen;
    this.distance = distance;
  }
}
