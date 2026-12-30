/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type NodeType, OrganizationParent, type Teammate } from "@noldova/teamrun.protocol";

import type { IOrganizationRows } from "../interfaces/i-organization-rows";

export class OrganizationExplorerDepartment implements IOrganizationRows {
  public readonly id: string;
  public readonly name: string;
  public readonly type: NodeType | null;
  public readonly color: string | null;
  public readonly teammates: readonly Teammate[];
  public readonly departments: readonly OrganizationExplorerDepartment[];

  public constructor(id: string, name: string, type: NodeType | null, color: string | null, teammates: readonly Teammate[],
    departments: readonly OrganizationExplorerDepartment[]) {
    this.id = id;
    this.name = name;
    this.type = type;
    this.color = color;
    this.teammates = teammates;
    this.departments = departments;
  }

  public get key(): string {
    return this.id;
  }

  public get parent(): OrganizationParent {
    return OrganizationParent.department(this.id);
  }

  public get everyTeammate(): readonly Teammate[] {
    return [...this.teammates, ...this.departments.flatMap(t => t.everyTeammate)];
  }

  public get everyDepartmentId(): readonly string[] {
    return [this.id, ...this.departments.flatMap(t => t.everyDepartmentId)];
  }
}
