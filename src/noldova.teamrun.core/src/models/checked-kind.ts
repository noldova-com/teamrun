/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CheckedKind {
  public readonly kind: string;
  public readonly name: string;
  public readonly update: string | null;
  public readonly isUnasked: boolean;

  public constructor(kind: string, name: string, update: string | null, isUnasked: boolean) {
    this.kind = kind;
    this.name = name;
    this.update = update;
    this.isUnasked = isUnasked;
  }
}
