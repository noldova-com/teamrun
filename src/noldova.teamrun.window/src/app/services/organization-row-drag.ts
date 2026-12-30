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
import type { TreeItemDirective } from "../components/projects-view/tree-item.directive";
import type { OrganizationExplorer } from "../models/organization-explorer";
import { OrganizationRowDrop } from "../models/organization-row-drop";
import { OrganizationRowTarget } from "../models/organization-row-target";

export class OrganizationRowDrag {
  private readonly rows: () => readonly TreeItemDirective[];
  private readonly organizations: () => readonly OrganizationExplorer[];
  private readonly follow: () => void = () => void this.mark();
  private find: () => OrganizationRowDrop | null = OrganizationRowDrag.nowhere;
  private marked: readonly HTMLElement[] = [];

  public constructor(rows: () => readonly TreeItemDirective[], organizations: () => readonly OrganizationExplorer[]) {
    this.rows = rows;
    this.organizations = organizations;
  }

  public start(view: HTMLElement): void {
    this.find = OrganizationRowDrag.nowhere;
    view.addEventListener("scroll", this.follow);
  }

  public aim(view: HTMLElement, organizationId: string, node: OrganizationParent, event: MouseEvent | TouchEvent): void {
    const points: readonly (MouseEvent | Touch)[] = event instanceof MouseEvent ? [event] : Array.from(event.touches).slice(0, 1);
    this.find = () => points.map(t => this.dropAt(view, organizationId, node, t.clientX, t.clientY)).find(t => !Object.isNull(t)) ?? null;
    this.mark();
  }

  public end(view: HTMLElement): OrganizationRowDrop | null {
    view.removeEventListener("scroll", this.follow);
    const drop = this.mark();
    this.clear();
    return drop;
  }

  private mark(): OrganizationRowDrop | null {
    this.clear();
    const drop = this.find();
    if (Object.isNull(drop))
      return null;
    this.marked = this.listed().filter(t => t.treeKey() === drop.markedKey).map(t => t.element);
    for (const element of this.marked)
      element.setAttribute(Resources.rowDropAttribute, drop.place);
    return drop;
  }

  private clear(): void {
    for (const element of this.marked)
      element.removeAttribute(Resources.rowDropAttribute);
    this.marked = [];
  }

  private dropAt(view: HTMLElement, organizationId: string, node: OrganizationParent, x: number, y: number): OrganizationRowDrop | null {
    const shown = view.getBoundingClientRect();
    const isInside = x >= shown.left && x < shown.right && y >= shown.top && y < shown.bottom;
    const target = isInside ? this.listed().find(t => OrganizationRowDrag.holds(t.element, y)) : undefined;
    const organization = this.organizations().find(t => t.id === organizationId);
    if (Object.isUndefined(target) || Object.isUndefined(organization))
      return null;
    const box = target.element.getBoundingClientRect();
    return OrganizationRowDrop.at(organization, node, new OrganizationRowTarget(target.treeKey(), target.treeParent(), (y - box.top) / box.height, target.isExpanded()));
  }

  private listed(): readonly TreeItemDirective[] {
    return this.rows().filter(t => !Object.isNull(t.element.closest(Resources.organizationListSelector)));
  }

  private static nowhere(): OrganizationRowDrop | null {
    return null;
  }

  private static holds(row: HTMLElement, y: number): boolean {
    const box = row.getBoundingClientRect();
    return y >= box.top && y < box.bottom + Number.parseFloat(getComputedStyle(row).marginBlockStart);
  }
}
