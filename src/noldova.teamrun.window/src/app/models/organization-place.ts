/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Chat, Organization } from "@noldova/teamrun.protocol";

export class OrganizationPlace {
  public static of(chat: Chat, teammateId: string | null, organizations: readonly Organization[]): string | null {
    const own = chat.organizationChat;
    if (Object.isNull(own) || own.teammateId !== teammateId)
      return null;
    const organization = organizations.find(t => t.id === own.organizationId);
    if (Object.isUndefined(organization))
      return null;
    const departmentId = organization.departmentOf(own.teammateId);
    return organization.departments.find(t => t.id === departmentId)?.name ?? organization.name;
  }
}
