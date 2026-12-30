/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class UnitMember {
  public readonly name: string;
  public readonly unitId: string | null;

  public constructor(name: string, unitId: string | null) {
    this.name = name;
    this.unitId = unitId;
  }
}
