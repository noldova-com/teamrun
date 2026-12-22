/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OwedRemoval {
  public readonly name: string;
  public readonly path: string | null;

  public constructor(name: string, path: string | null) {
    this.name = name;
    this.path = path;
  }
}
