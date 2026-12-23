/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Chat, type Organization, OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class OrganizationPlace {
  public static isOwnChat(chat: Chat, teammateIds: readonly string[]): boolean {
    const own = chat.organizationChat;
    return !Object.isNull(own) && !chat.titleChosen && teammateIds.length === 1 && teammateIds.includes(own.teammateId);
  }

  public static labelOf(chat: Chat, teammateIds: readonly string[], organizations: readonly Organization[], titled: (title: string) => string): string {
    return OrganizationPlace.isOwnChat(chat, teammateIds)
      ? Resources.formatOrganizationPlace(OrganizationPlace.of(chat, teammateIds, organizations) ?? Resources.organizationTitle) : titled(chat.title);
  }

  public static of(chat: Chat, teammateIds: readonly string[], organizations: readonly Organization[]): string | null {
    const own = chat.organizationChat;
    if (Object.isNull(own) || teammateIds.length !== 1 || !teammateIds.includes(own.teammateId))
      return null;
    const organization = organizations.find(t => t.id === own.organizationId);
    if (Object.isUndefined(organization) || Object.isNull(organization.parentOf(OrganizationParent.teammate(own.teammateId))))
      return null;
    const departmentId = organization.departmentOf(own.teammateId);
    return organization.departments.find(t => t.id === departmentId)?.name ?? organization.name;
  }
}
