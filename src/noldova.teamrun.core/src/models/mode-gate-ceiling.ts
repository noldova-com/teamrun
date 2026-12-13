/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ModeGateCeiling {
  public readonly teammate: string;
  public readonly level: number;
  public readonly plansFirst: boolean;
  public readonly ownKind: string | null;
  public readonly ownMode: string | null;

  public constructor(teammate: string, level: number, plansFirst: boolean, ownKind: string | null, ownMode: string | null) {
    this.teammate = teammate;
    this.level = level;
    this.plansFirst = plansFirst;
    this.ownKind = ownKind;
    this.ownMode = ownMode;
  }
}
