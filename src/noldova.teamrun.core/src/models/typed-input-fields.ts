/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


export class TypedInputFields {
  public readonly target: string;
  public readonly typed: string;

  public constructor(target: string, typed: string) {
    this.target = target;
    this.typed = typed;
  }
}
