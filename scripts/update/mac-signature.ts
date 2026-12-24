/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class MacSignature {
  private static readonly IDENTIFIER: RegExp = /^Identifier=(.+)$/m;
  private static readonly TEAM: RegExp = /^TeamIdentifier=([A-Z0-9]{10})$/m;

  public readonly identifier: string;
  public readonly team: string;

  public constructor(identifier: string, team: string) {
    this.identifier = identifier;
    this.team = team;
  }

  public static parse(text: string): MacSignature | null {
    const identifier = MacSignature.IDENTIFIER.exec(text)?.[1];
    const team = MacSignature.TEAM.exec(text)?.[1];
    return Object.isUndefined(identifier) || Object.isUndefined(team) ? null : new MacSignature(identifier, team);
  }

  public equals(other: MacSignature): boolean {
    return this.identifier === other.identifier && this.team === other.team;
  }
}
