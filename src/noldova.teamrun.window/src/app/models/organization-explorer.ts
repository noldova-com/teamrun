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
import { MixedRows } from "./mixed-rows";
import { OrganizationExplorerDepartment } from "./organization-explorer-department";
import type { ProjectsLayout } from "./projects-layout";

export class OrganizationExplorer {
  public readonly id: string;
  public readonly name: string;
  public readonly folder: string | null;
  public readonly key: string;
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
    const departments: OrganizationExplorerDepartment[] = [];
    const visit = (parent: OrganizationParent, path: readonly string[]): void => {
      for (const child of organization.childrenOf(parent)) {
        const department = child.kind === OrganizationNodeKind.Department ? organization.departments.find(t => t.id === child.id) : undefined;
        const names = Object.isUndefined(department) ? path : [...path, department.name];
        if (!Object.isUndefined(department))
          departments.push(new OrganizationExplorerDepartment(department.id, names.join(Resources.departmentPathSeparator),
            organization.typeOf(department.id), department.colorOf(organization.typeOf(department.id)), teammatesIn(department.id, department.id)));
        visit(child, names);
      }
    };
    visit(OrganizationParent.person, []);
    return new OrganizationExplorer(organization, teammatesIn(null, Resources.formatOrganizationExplorerKey(organization.id)),
      OrganizationExplorer.arranged(organization, departments, t => OrganizationParent.department(t),
        layout.organizationOrderOf(Resources.formatDepartmentsKey(organization.id))));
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
