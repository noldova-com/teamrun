/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Chat, type Organization, type OrganizationChat, OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class OrganizationPlace {
  public static isOwnChat(chat: Chat, teammateIds: readonly string[]): boolean {
    return !Object.isNull(OrganizationPlace.ownOf(chat, teammateIds));
  }

  public static labelOf(chat: Chat, teammateIds: readonly string[], organizations: readonly Organization[], titled: (title: string) => string): string {
    const own = OrganizationPlace.ownOf(chat, teammateIds);
    return Object.isNull(own) ? titled(chat.title) : Resources.formatOrganizationPlace(OrganizationPlace.of(own, organizations) ?? Resources.organizationTitle);
  }

  private static ownOf(chat: Chat, teammateIds: readonly string[]): OrganizationChat | null {
    const own = chat.organizationChat;
    return !Object.isNull(own) && !chat.titleChosen && teammateIds.length === 1 && teammateIds.includes(own.teammateId) ? own : null;
  }

  private static of(own: OrganizationChat, organizations: readonly Organization[]): string | null {
    const organization = organizations.find(t => t.id === own.organizationId);
    if (Object.isUndefined(organization) || Object.isNull(organization.parentOf(OrganizationParent.teammate(own.teammateId))))
      return null;
    const departmentId = organization.departmentOf(own.teammateId);
    return organization.departments.find(t => t.id === departmentId)?.name ?? organization.name;
  }
}
