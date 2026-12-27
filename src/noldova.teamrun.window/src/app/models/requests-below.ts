/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Chat, Organization } from "@noldova/teamrun.protocol";

export class RequestsBelow {
  public static isBelow(chat: Chat | null, top: Chat | null, organizations: readonly Organization[]): boolean {
    const [place, topPlace] = [chat?.organizationChat ?? null, top?.organizationChat ?? null];
    if (Object.isNull(place) || Object.isNull(topPlace) || place.organizationId !== topPlace.organizationId)
      return false;
    return organizations.some(t => t.id === place.organizationId && RequestsBelow.leads(t, topPlace.teammateId, place.teammateId));
  }

  private static leads(organization: Organization, leaderId: string, teammateId: string): boolean {
    const passed = new Set([teammateId]);
    for (let current = organization.managerOf(teammateId); !Object.isNull(current) && !passed.has(current); current = organization.managerOf(current)) {
      if (current === leaderId)
        return true;
      passed.add(current);
    }
    return false;
  }
}
