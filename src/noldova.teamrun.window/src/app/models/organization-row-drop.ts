/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { RowDropPlace } from "../enums/row-drop-place";
import type { IOrganizationRows } from "../interfaces/i-organization-rows";
import type { OrganizationExplorer } from "./organization-explorer";
import type { OrganizationExplorerRow } from "./organization-explorer-row";
import type { OrganizationRowTarget } from "./organization-row-target";

export class OrganizationRowDrop {
  public readonly organization: OrganizationExplorer;
  public readonly row: OrganizationExplorerRow;
  public readonly container: IOrganizationRows;
  public readonly placed: readonly string[];
  public readonly markedKey: string;
  public readonly place: RowDropPlace;

  private constructor(organization: OrganizationExplorer, row: OrganizationExplorerRow, container: IOrganizationRows, placed: readonly string[], markedKey: string,
    place: RowDropPlace) {
    this.organization = organization;
    this.row = row;
    this.container = container;
    this.placed = placed;
    this.markedKey = markedKey;
    this.place = place;
  }

  public static at(organization: OrganizationExplorer, node: OrganizationParent, over: OrganizationRowTarget): OrganizationRowDrop | null {
    const row = organization.rowFor(node);
    if (Object.isNull(row))
      return null;
    if (over.key === organization.key)
      return OrganizationRowDrop.into(organization, row, organization).allowed();
    const target = organization.rowOf(over.key);
    if (Object.isNull(target) || target.key === row.key || target.container.key !== over.parentKey)
      return null;
    const edge = row.isTeammate ? Resources.teammateDropEdge : Resources.unitDropEdge;
    const isBefore = over.share < edge;
    if (target.isTeammate !== row.isTeammate || !(isBefore || (over.share >= 1 - edge && !over.isOpen)))
      return OrganizationRowDrop.into(organization, row, target.unit ?? target.container).allowed();
    const placed = row.siblingsIn(target.container).filter(t => t !== row.id);
    placed.splice(placed.indexOf(target.id) + (isBefore ? 0 : 1), 0, row.id);
    return new OrganizationRowDrop(organization, row, target.container, placed, target.key, isBefore ? RowDropPlace.Before : RowDropPlace.After).allowed();
  }

  public static into(organization: OrganizationExplorer, row: OrganizationExplorerRow, container: IOrganizationRows): OrganizationRowDrop {
    return new OrganizationRowDrop(organization, row, container, [...row.siblingsIn(container).filter(t => t !== row.id), row.id], container.key, RowDropPlace.Into);
  }

  public get isMove(): boolean {
    return this.container !== this.row.container;
  }

  private allowed(): OrganizationRowDrop | null {
    const isRefused = this.isMove ? !this.organization.canHold(this.row.node, this.container.parent)
      : this.row.siblingsIn(this.container).every((t, i) => t === this.placed[i]);
    return isRefused ? null : this;
  }
}
