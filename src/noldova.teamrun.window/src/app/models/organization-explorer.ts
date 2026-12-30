/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Organization, OrganizationNodeKind, OrganizationParent, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { IOrganizationRows } from "../interfaces/i-organization-rows";
import { MixedRows } from "./mixed-rows";
import { OrganizationExplorerDepartment } from "./organization-explorer-department";
import { OrganizationExplorerRow } from "./organization-explorer-row";
import { OrganizationPlaceChoice } from "./organization-place-choice";
import type { ProjectsLayout } from "./projects-layout";

export class OrganizationExplorer implements IOrganizationRows {
  public readonly id: string;
  public readonly name: string;
  public readonly folder: string | null;
  public readonly key: string;
  public readonly parent: OrganizationParent = OrganizationParent.person;
  public readonly teammates: readonly Teammate[];
  public readonly departments: readonly OrganizationExplorerDepartment[];
  private readonly organization: Organization;

  private constructor(organization: Organization, teammates: readonly Teammate[], departments: readonly OrganizationExplorerDepartment[]) {
    this.organization = organization;
    this.id = organization.id;
    this.name = organization.name;
    this.folder = organization.folder;
    this.key = Resources.formatOrganizationExplorerKey(organization.id);
    this.teammates = teammates;
    this.departments = departments;
  }

  public static of(organization: Organization, teammates: readonly Teammate[], layout: ProjectsLayout): OrganizationExplorer {
    const teammatesUnder = (parent: OrganizationParent): readonly Teammate[] => organization.childrenOf(parent).flatMap(key =>
      key.kind === OrganizationNodeKind.Department ? [] : [...teammates.filter(t => key.equals(OrganizationParent.teammate(t.id))), ...teammatesUnder(key)]);
    const teammatesIn = (departmentId: string | null, key: string): readonly Teammate[] => OrganizationExplorer.arranged(organization,
      teammatesUnder(OrganizationParent.departmentOrPerson(departmentId)), t => OrganizationParent.teammate(t), layout.organizationOrderOf(key));
    const departmentsUnder = (parent: OrganizationParent): readonly OrganizationExplorerDepartment[] => organization.childrenOf(parent).flatMap(child => {
      const department = child.kind === OrganizationNodeKind.Department ? organization.departments.find(t => t.id === child.id) : undefined;
      return Object.isUndefined(department) ? departmentsUnder(child) : [new OrganizationExplorerDepartment(department.id, department.name,
        organization.typeOf(department.id), department.colorOf(organization.typeOf(department.id)), teammatesIn(department.id, department.id),
        departmentsIn(child, department.id))];
    });
    const departmentsIn = (parent: OrganizationParent, id: string): readonly OrganizationExplorerDepartment[] => OrganizationExplorer.arranged(organization,
      departmentsUnder(parent), t => OrganizationParent.department(t), layout.organizationOrderOf(Resources.formatDepartmentsKey(id)));
    return new OrganizationExplorer(organization, teammatesIn(null, Resources.formatOrganizationExplorerKey(organization.id)),
      departmentsIn(OrganizationParent.person, organization.id));
  }

  public rowOf(key: string): OrganizationExplorerRow | null {
    return OrganizationExplorerRow.under(this).find(t => t.key === key) ?? null;
  }

  public rowFor(node: OrganizationParent): OrganizationExplorerRow | null {
    return OrganizationExplorerRow.under(this).find(t => t.node.equals(node)) ?? null;
  }

  public pathTo(rows: IOrganizationRows): readonly IOrganizationRows[] {
    const row = OrganizationExplorerRow.under(this).find(t => t.unit === rows);
    return Object.isUndefined(row) ? [rows] : [...this.pathTo(row.container), rows];
  }

  public canHold(node: OrganizationParent, parent: OrganizationParent): boolean {
    return Object.isNull(this.organization.moveError(node, parent));
  }

  public choicesFor(row: OrganizationExplorerRow): readonly OrganizationPlaceChoice[] {
    const under = (rows: IOrganizationRows, path: readonly string[]): readonly OrganizationPlaceChoice[] => [
      ...rows === row.container || !this.canHold(row.node, rows.parent) ? []
        : [new OrganizationPlaceChoice(rows.parent, path.length === 0 ? rows.name : path.join(Resources.departmentPathSeparator))],
      ...rows.departments.flatMap(t => under(t, [...path, t.name]))];
    return under(this, []);
  }

  public rowsUnder(parent: OrganizationParent): IOrganizationRows {
    return this.rowFor(parent)?.unit ?? this;
  }

  public orderIn(parent: OrganizationParent, row: OrganizationExplorerRow, placed: readonly string[]): number {
    return placed.slice(0, placed.indexOf(row.id)).filter(t => this.organization.parentOf(row.nodeOf(t))?.equals(parent) === true).length;
  }

  public siblingIndexOf(id: string, order: readonly string[], nodeOf: (id: string) => OrganizationParent): number {
    return OrganizationExplorer.mixedRowsOf(this.organization, order, nodeOf).siblingIndexOf(id);
  }

  private static arranged<T extends Teammate | OrganizationExplorerDepartment>(organization: Organization, rows: readonly T[],
    nodeOf: (id: string) => OrganizationParent, order: readonly string[]): readonly T[] {
    return OrganizationExplorer.mixedRowsOf(organization, rows.map(t => t.id), nodeOf).arrange(order).flatMap(id => rows.filter(t => t.id === id));
  }

  private static mixedRowsOf(organization: Organization, ids: readonly string[], nodeOf: (id: string) => OrganizationParent): MixedRows {
    return new MixedRows(ids, t => JSON.stringify(organization.parentOf(nodeOf(t))));
  }
}
