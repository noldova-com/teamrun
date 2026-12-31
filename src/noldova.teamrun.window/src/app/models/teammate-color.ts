/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources as ProtocolResources, Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class TeammateColor {
  public static byCreation(teammates: readonly Teammate[]): ReadonlyMap<string, number> {
    return Teammate.colorsByCreation(teammates);
  }

  public static of(teammateId: string | null, colors: ReadonlyMap<string, number> = new Map()): number | null {
    return Object.isNull(teammateId) ? null : TeammateColor.ofTeammate(teammateId, colors);
  }

  public static ofTeammate(teammateId: string, colors: ReadonlyMap<string, number>): number {
    const color = colors.get(teammateId);
    if (!Object.isUndefined(color))
      return color;
    let hash = Resources.teammateColorHashOffset;
    for (let index = 0; index < teammateId.length; index++)
      hash = Math.imul(hash ^ teammateId.charCodeAt(index), Resources.teammateColorHashPrime) >>> 0;
    return hash % ProtocolResources.teammateColorCount + 1;
  }
}
