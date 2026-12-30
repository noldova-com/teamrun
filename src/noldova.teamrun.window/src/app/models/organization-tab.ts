/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Chat, type Organization, OrganizationNodeKind, OrganizationParent, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class OrganizationTab {
  public readonly title: string;
  public readonly place: string;
  public readonly tooltip: string;

  private constructor(title: string, place: string, tooltip: string) {
    this.title = title;
    this.place = place;
    this.tooltip = tooltip;
  }

  public static of(chat: Chat, teammate: Teammate, organization: Organization, isNameShared: boolean): OrganizationTab {
    const units = organization.pathOf(OrganizationParent.teammate(teammate.id)).filter(t => t.kind === OrganizationNodeKind.Department)
      .flatMap(t => organization.departments.filter(u => u.id === t.id).map(u => u.name));
    const place = [Resources.organizationTitle, organization.name, ...units, teammate.name];
    if (chat.titleChosen)
      return new OrganizationTab(chat.title, chat.title, OrganizationTab.join([chat.title, ...place]));
    const title = isNameShared ? OrganizationTab.join([teammate.name, organization.name]) : teammate.name;
    return new OrganizationTab(title, organization.name, OrganizationTab.join(place));
  }

  public equals(other: OrganizationTab | null): boolean {
    return !Object.isNull(other) && this.title === other.title && this.tooltip === other.tooltip;
  }

  private static join(names: readonly string[]): string {
    return names.join(Resources.titleSeparator);
  }
}
