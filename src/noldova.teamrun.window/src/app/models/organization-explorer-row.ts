/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OrganizationNodeKind, OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IOrganizationRows } from "../interfaces/i-organization-rows";

export class OrganizationExplorerRow {
  public readonly key: string;
  public readonly name: string;
  public readonly node: OrganizationParent;
  public readonly container: IOrganizationRows;
  public readonly unit: IOrganizationRows | null;

  private constructor(key: string, name: string, node: OrganizationParent, container: IOrganizationRows, unit: IOrganizationRows | null) {
    this.key = key;
    this.name = name;
    this.node = node;
    this.container = container;
    this.unit = unit;
  }

  public static under(container: IOrganizationRows): readonly OrganizationExplorerRow[] {
    return [...container.teammates.map(t => new OrganizationExplorerRow(OrganizationExplorerRow.teammateKeyOf(container, t.id), t.name, OrganizationParent.teammate(t.id), container, null)),
      ...container.departments.flatMap(t => [new OrganizationExplorerRow(t.key, t.name, t.parent, container, t), ...OrganizationExplorerRow.under(t)])];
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

  public get id(): string {
    return this.node.id ?? String.empty;
  }

  public get isTeammate(): boolean {
    return this.node.kind === OrganizationNodeKind.Teammate;
  }
}
