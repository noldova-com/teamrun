/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { RowDropPlace } from "../enums/row-drop-place";
import type { IOrganizationRows } from "../interfaces/i-organization-rows";
import type { OrganizationExplorer } from "./organization-explorer";
import type { OrganizationExplorerRow } from "./organization-explorer-row";

export class OrganizationRowDrop {
  public readonly row: OrganizationExplorerRow;
  public readonly container: IOrganizationRows;
  public readonly placed: readonly string[];
  public readonly markedKey: string;
  public readonly place: RowDropPlace;

  private constructor(row: OrganizationExplorerRow, container: IOrganizationRows, placed: readonly string[], markedKey: string, place: RowDropPlace) {
    this.row = row;
    this.container = container;
    this.placed = placed;
    this.markedKey = markedKey;
    this.place = place;
  }

  public static at(organization: OrganizationExplorer, row: OrganizationExplorerRow, targetKey: string, share: number, isOpen: boolean): OrganizationRowDrop | null {
    if (targetKey === organization.key)
      return OrganizationRowDrop.into(organization, row, organization);
    const target = organization.rowOf(targetKey);
    if (Object.isNull(target) || target.key === row.key)
      return null;
    const edge = row.isTeammate ? Resources.teammateDropEdge : Resources.unitDropEdge;
    const isBefore = share < edge;
    if (target.isTeammate !== row.isTeammate || !(isBefore || (share >= 1 - edge && !isOpen)))
      return OrganizationRowDrop.into(organization, row, target.unit ?? target.container);
    const placed = row.siblingsIn(target.container).filter(t => t !== row.id);
    placed.splice(placed.indexOf(target.id) + (isBefore ? 0 : 1), 0, row.id);
    return OrganizationRowDrop.of(organization, row, target.container, placed, target.key, isBefore ? RowDropPlace.Before : RowDropPlace.After);
  }

  public static into(organization: OrganizationExplorer, row: OrganizationExplorerRow, container: IOrganizationRows): OrganizationRowDrop | null {
    return OrganizationRowDrop.of(organization, row, container, [...row.siblingsIn(container).filter(t => t !== row.id), row.id], container.key, RowDropPlace.Into);
  }

  public get isMove(): boolean {
    return this.container !== this.row.container;
  }

  private static of(organization: OrganizationExplorer, row: OrganizationExplorerRow, container: IOrganizationRows, placed: readonly string[], markedKey: string,
    place: RowDropPlace): OrganizationRowDrop | null {
    const drop = new OrganizationRowDrop(row, container, placed, markedKey, place);
    const isRefused = drop.isMove ? !organization.canHold(row.node, container.parent) : row.siblingsIn(container).every((t, i) => t === placed[i]);
    return isRefused ? null : drop;
  }
}
