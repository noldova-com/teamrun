/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PlacePeople {
  public readonly members: readonly string[];
  public readonly lead: string | null;

  public constructor(members: readonly string[], lead: string | null) {
    this.members = members;
    this.lead = lead;
  }
}
