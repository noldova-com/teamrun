/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { TreeItemDirective } from "../components/projects-view/tree-item.directive";
import type { OrganizationExplorer } from "../models/organization-explorer";
import type { OrganizationExplorerRow } from "../models/organization-explorer-row";
import { OrganizationRowDrop } from "../models/organization-row-drop";

export class OrganizationRowDrag {
  private readonly rows: () => readonly TreeItemDirective[];
  private drop: OrganizationRowDrop | null = null;
  private marked: readonly HTMLElement[] = [];

  public constructor(rows: () => readonly TreeItemDirective[]) {
    this.rows = rows;
  }

  public aim(organization: OrganizationExplorer, row: OrganizationExplorerRow, y: number): void {
    const rows = this.rows().filter(t => !Object.isNull(t.element.closest(Resources.organizationListSelector)));
    const target = rows.find(t => OrganizationRowDrag.holds(t.element, y));
    this.clear();
    if (Object.isUndefined(target))
      return;
    const box = target.element.getBoundingClientRect();
    this.drop = OrganizationRowDrop.at(organization, row, target.treeKey(), (y - box.top) / box.height, target.isExpanded());
    const drop = this.drop;
    if (Object.isNull(drop))
      return;
    this.marked = rows.filter(t => t.treeKey() === drop.markedKey).map(t => t.element);
    for (const element of this.marked)
      element.setAttribute(Resources.rowDropAttribute, drop.place);
  }

  public end(): OrganizationRowDrop | null {
    const drop = this.drop;
    this.clear();
    return drop;
  }

  private clear(): void {
    for (const element of this.marked)
      element.removeAttribute(Resources.rowDropAttribute);
    this.marked = [];
    this.drop = null;
  }

  private static holds(row: HTMLElement, y: number): boolean {
    const box = row.getBoundingClientRect();
    return y >= box.top && y < box.bottom + Number.parseFloat(getComputedStyle(row).marginBlockStart);
  }
}
