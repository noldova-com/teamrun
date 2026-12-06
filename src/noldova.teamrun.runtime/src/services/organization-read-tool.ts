/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolHandler, type ToolCall, ToolContent, ToolFailure, ToolFailureCode, ToolFailureException, ToolResult } from "@noldova/desktop.runtime";
import type { JsonObject } from "@noldova/context.json";
import "@noldova/context.core";
import type { IOrganizationService, ITeammatesService } from "@noldova/teamrun.core";
import { type Organization, OrganizationNodeKind, OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { OrganizationPlaceTool } from "./organization-place-tool.js";

export class OrganizationReadTool implements IToolHandler {
  private readonly organization: IOrganizationService;
  private readonly teammates: ITeammatesService;

  public constructor(organization: IOrganizationService, teammates: ITeammatesService) {
    this.organization = organization;
    this.teammates = teammates;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const caller = OrganizationPlaceTool.callerOf(call);
    const named = call.arguments[Resources.organizationIdArgument];
    const own = (await this.organization.listAsync()).filter(t => t.placements.some(u => u.teammateId === caller));
    const read = Object.isUndefined(named) ? own : own.filter(t => t.id === named);
    if (read.length === 0 && !Object.isUndefined(named))
      throw new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, Resources.organizationReadOutsideRefused));
    const names = new Map<string, string>();
    for (const teammate of await this.teammates.listAsync())
      names.set(teammate.id, teammate.name);
    const trees = read.map(t => OrganizationReadTool.treeOf(t, names));
    return new ToolResult([ToolContent.fromText(JSON.stringify(trees), Resources.formatToolOrigin(Resources.readOrganizationTool))]);
  }

  private static treeOf(organization: Organization, names: ReadonlyMap<string, string>): JsonObject {
    const units: JsonObject[] = [];
    const teammates: JsonObject[] = [];
    OrganizationReadTool.visit(organization, names, OrganizationParent.person, units, teammates);
    return {
      [Resources.idField]: organization.id,
      [Resources.nameField]: organization.name,
      [Resources.unitTypesField]: organization.nodeTypes.map(t => ({ [Resources.idField]: t.id, [Resources.nameField]: t.name })),
      [Resources.unitsField]: units,
      [Resources.teammatesField]: teammates
    };
  }

  private static visit(organization: Organization, names: ReadonlyMap<string, string>, parent: OrganizationParent, units: JsonObject[],
    teammates: JsonObject[]): void {
    for (const unit of organization.departmentsUnder(parent)) {
      units.push({
        [Resources.idField]: unit.id, [Resources.nameField]: unit.name, [Resources.typeIdField]: unit.typeId,
        [Resources.underUnitIdField]: OrganizationReadTool.idUnder(parent, OrganizationNodeKind.Department),
        [Resources.underTeammateIdField]: OrganizationReadTool.idUnder(parent, OrganizationNodeKind.Teammate), [Resources.leadIdField]: unit.leaderId
      });
      OrganizationReadTool.visit(organization, names, OrganizationParent.department(unit.id), units, teammates);
    }
    for (const placement of organization.placementsUnder(parent)) {
      teammates.push({
        [Resources.idField]: placement.teammateId, [Resources.nameField]: names.get(placement.teammateId) ?? null,
        [Resources.unitIdField]: organization.departmentOf(placement.teammateId), [Resources.reportsToIdField]: organization.managerOf(placement.teammateId)
      });
      OrganizationReadTool.visit(organization, names, OrganizationParent.teammate(placement.teammateId), units, teammates);
    }
  }

  private static idUnder(parent: OrganizationParent, kind: OrganizationNodeKind): string | null {
    return parent.kind === kind ? parent.id : null;
  }
}
