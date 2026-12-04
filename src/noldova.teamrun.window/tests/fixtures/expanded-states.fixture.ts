/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ExpandedStates {
  public readonly name: string | null;
  public readonly expand: string | null;

  public constructor(name: string | null, expand: string | null) {
    this.name = name;
    this.expand = expand;
  }
}
