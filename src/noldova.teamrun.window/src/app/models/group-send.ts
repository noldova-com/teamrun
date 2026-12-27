/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OrganizationTarget } from "@noldova/teamrun.protocol";

import type { GroupSends } from "./group-sends";
import type { SendPlace } from "./send-place";

export class GroupSend {
  public readonly sends: GroupSends;
  public readonly organizationId: string;
  public readonly target: OrganizationTarget;
  public readonly draftKey: string;
  public readonly places: ReadonlyMap<string, SendPlace>;

  public constructor(sends: GroupSends, organizationId: string, target: OrganizationTarget, draftKey: string, places: ReadonlyMap<string, SendPlace>) {
    this.sends = sends;
    this.organizationId = organizationId;
    this.target = target;
    this.draftKey = draftKey;
    this.places = places;
  }

  public leave(): void {
    for (const place of this.places.values())
      place.leave();
  }
}
