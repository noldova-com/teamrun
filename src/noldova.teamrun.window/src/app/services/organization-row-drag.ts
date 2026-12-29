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
import { OrganizationRowDrop } from "../models/organization-row-drop";

export class OrganizationRowDrag {
  private readonly rows: () => readonly TreeItemDirective[];
  private drop: OrganizationRowDrop | null = null;
  private marked: HTMLElement | null = null;

  public constructor(rows: () => readonly TreeItemDirective[]) {
    this.rows = rows;
  }

  public aim(organization: OrganizationExplorer, key: string, y: number): void {
    const rows = this.rows().filter(t => !Object.isNull(t.element.closest(Resources.organizationListSelector)));
    const target = rows.find(t => OrganizationRowDrag.holds(t.element, y));
    const row = organization.rowOf(key);
    const box = target?.element.getBoundingClientRect();
    this.clear();
    if (Object.isUndefined(target) || Object.isUndefined(box) || Object.isNull(row))
      return;
    this.drop = OrganizationRowDrop.at(organization, row, target.treeKey(), (y - box.top) / box.height, target.isExpanded());
    const drop = this.drop;
    if (Object.isNull(drop))
      return;
    this.marked = rows.find(t => t.treeKey() === drop.markedKey)?.element ?? null;
    this.marked?.setAttribute(Resources.rowDropAttribute, drop.place);
  }

  public end(): OrganizationRowDrop | null {
    const drop = this.drop;
    this.clear();
    return drop;
  }

  private clear(): void {
    this.marked?.removeAttribute(Resources.rowDropAttribute);
    this.marked = null;
    this.drop = null;
  }

  private static holds(row: HTMLElement, y: number): boolean {
    const box = row.getBoundingClientRect();
    return y >= box.top && y < box.bottom + Number.parseFloat(getComputedStyle(row).marginBlockStart);
  }
}
