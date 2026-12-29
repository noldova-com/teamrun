/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationNodeKind, OrganizationParent, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IOrganizationRows } from "../interfaces/i-organization-rows";
import { OrganizationExplorerDepartment } from "./organization-explorer-department";

export class OrganizationExplorerRow {
  public readonly key: string;
  public readonly id: string;
  public readonly name: string;
  public readonly node: OrganizationParent;
  public readonly container: IOrganizationRows;
  public readonly unit: IOrganizationRows | null;

  private constructor(key: string, id: string, name: string, kind: OrganizationNodeKind, container: IOrganizationRows, unit: IOrganizationRows | null) {
    this.key = key;
    this.id = id;
    this.name = name;
    this.node = new OrganizationParent(kind, id);
    this.container = container;
    this.unit = unit;
  }

  public static of(container: IOrganizationRows, item: Teammate | OrganizationExplorerDepartment): OrganizationExplorerRow {
    return item instanceof OrganizationExplorerDepartment
      ? new OrganizationExplorerRow(item.key, item.id, item.name, OrganizationNodeKind.Department, container, item)
      : new OrganizationExplorerRow(OrganizationExplorerRow.teammateKeyOf(container, item.id), item.id, item.name, OrganizationNodeKind.Teammate, container, null);
  }

  public static under(container: IOrganizationRows): readonly OrganizationExplorerRow[] {
    return [...container.teammates.map(t => OrganizationExplorerRow.of(container, t)),
      ...container.departments.flatMap(t => [OrganizationExplorerRow.of(container, t), ...OrganizationExplorerRow.under(t)])];
  }

  public static teammateKeyOf(container: IOrganizationRows, teammateId: string): string {
    return container.key + Resources.imageKeySeparator + teammateId;
  }

  public keyIn(container: IOrganizationRows): string {
    return this.isTeammate ? OrganizationExplorerRow.teammateKeyOf(container, this.id) : this.key;
  }

  public siblingsIn(container: IOrganizationRows): readonly string[] {
    return (this.isTeammate ? container.teammates : container.departments).map(t => t.id);
  }

  public orderKeyIn(container: IOrganizationRows): string {
    return this.isTeammate ? container.key : Resources.formatDepartmentsKey(container.id);
  }

  public nodeOf(id: string): OrganizationParent {
    return new OrganizationParent(this.node.kind, id);
  }

  public get isTeammate(): boolean {
    return this.node.kind === OrganizationNodeKind.Teammate;
  }
}
