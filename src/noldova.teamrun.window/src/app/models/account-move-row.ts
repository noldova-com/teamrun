/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { TeammateFallback } from "@noldova/teamrun.protocol";

export class AccountMoveRow {
  public readonly entry: TeammateFallback;
  public readonly teammateIds: readonly string[];
  public readonly label: string;
  public readonly description: string;
  public readonly isInUse: boolean;
  public readonly canMove: boolean;

  public constructor(entry: TeammateFallback, teammateIds: readonly string[], label: string, description: string, isInUse: boolean, canMove: boolean) {
    this.entry = entry;
    this.teammateIds = teammateIds;
    this.label = label;
    this.description = description;
    this.isInUse = isInUse;
    this.canMove = canMove;
  }

  public get key(): string {
    return [this.entry.providerId, this.entry.model].join(String.empty);
  }
}
