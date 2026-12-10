/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";
import { FlowLineShape } from "../enums/flow-line-shape";
import type { FlowBox } from "./flow-box";
import { FlowFrame } from "./flow-frame";
import { FlowNode } from "./flow.node";
import { FlowPoint } from "./flow-point";

export class TreeFlowLines {
  private readonly frame: FlowFrame;

  private constructor(container: HTMLElement) {
    this.frame = new FlowFrame(container);
  }

  public static nodesIn(container: HTMLElement): ReadonlyMap<string, FlowNode> {
    const lines = new TreeFlowLines(container);
    const nodes = new Map<string, FlowNode>();
    for (const element of container.querySelectorAll<HTMLElement>(Resources.flowNodeSelector)) {
      const key = String(element.dataset[Resources.flowNodeData]);
      nodes.set(key, new FlowNode(key, element.dataset[Resources.flowParentData] ?? null, lines.boxOf(element), lines.uplinkOf(element)));
    }
    return nodes;
  }

  private uplinkOf(element: HTMLElement): readonly FlowPoint[] {
    const box = this.boxOf(element);
    const shape = element.dataset[Resources.flowShapeData];
    const above = element.previousElementSibling;
    const kid = element.closest(Resources.flowKidSelector);
    const grid = element.closest(Resources.flowReportsSelector);
    const holder = Object.isNull(grid) || !Object.isNull(kid) && grid.contains(kid) ? null : grid;
    const kids = element.closest(Resources.flowKidsSelector);
    if (shape === FlowLineShape.Stem && !Object.isNull(above)) {
      const stem = this.boxOf(above);
      const line = stem.left + stem.width / 2;
      return [new FlowPoint(line, box.top), new FlowPoint(line, stem.top)];
    }
    const x = box.left + box.width / 2;
    if (shape === FlowLineShape.Grid && !Object.isNull(holder)) {
      if (box.top === Math.min(...this.cardsOf(holder).map(t => t.top)))
        return [new FlowPoint(x, box.top), ...this.overGrid(holder, x)];
      return this.alongRail(holder, box);
    }
    if ((shape === FlowLineShape.Bus || shape === FlowLineShape.Grid) && !Object.isNull(kid) && !Object.isNull(kids)) {
      const one = this.boxOf(kid);
      const all = this.boxOf(kids);
      const middle = all.left + all.width / 2;
      const grid = TreeFlowLines.previousOf(kids, Resources.flowReportsSelector);
      if (Object.isNull(grid))
        return [new FlowPoint(x, box.top), new FlowPoint(x, one.top), new FlowPoint(middle, one.top), new FlowPoint(middle, all.top)];
      const side = this.sideOf(grid, x);
      if (side >= box.left && side <= box.left + box.width)
        return this.pastGrid(grid, box, side);
      return [new FlowPoint(x, box.top), new FlowPoint(x, one.top), new FlowPoint(side, one.top), ...this.overGrid(grid, side)];
    }
    return [];
  }

  private alongRail(grid: Element, box: FlowBox): readonly FlowPoint[] {
    const reports = this.boxOf(grid);
    const x = box.left + box.width / 2;
    const bar = box.top - TreeFlowLines.pixels(getComputedStyle(grid).rowGap) / 2;
    const rail = Math.min(...this.cardsOf(grid).map(t => t.left)) - TreeFlowLines.gapOf(grid);
    const top = reports.top + TreeFlowLines.pixels(getComputedStyle(grid, Resources.beforePseudo).height);
    const middle = reports.left + reports.width / 2;
    return [new FlowPoint(x, box.top), new FlowPoint(x, bar), new FlowPoint(rail, bar), new FlowPoint(rail, top), new FlowPoint(middle, top),
      new FlowPoint(middle, reports.top)];
  }

  private pastGrid(grid: Element, box: FlowBox, side: number): readonly FlowPoint[] {
    const y = box.top + TreeFlowLines.gapOf(grid);
    return [new FlowPoint(box.left + box.width / 2, y), new FlowPoint(side, y), ...this.overGrid(grid, side)];
  }

  private sideOf(grid: Element, x: number): number {
    const gap = TreeFlowLines.gapOf(grid);
    const row = this.firstRowOf(grid);
    const sides = row.length > 1 ? row.slice(1).map(t => t.left - gap) : row.flatMap(t => [t.left - gap, t.left + t.width + gap]);
    return sides.reduce((t, u) => Math.abs(u - x) < Math.abs(t - x) ? u : t);
  }

  private overGrid(grid: Element, x: number): readonly FlowPoint[] {
    const reports = this.boxOf(grid);
    const row = this.firstRowOf(grid);
    const outside = x < Math.min(...row.map(t => t.left)) || x > Math.max(...row.map(t => t.left + t.width));
    const y = outside ? reports.top - TreeFlowLines.gapOf(grid) : reports.top + TreeFlowLines.pixels(getComputedStyle(grid, Resources.beforePseudo).height);
    const middle = reports.left + reports.width / 2;
    return [new FlowPoint(x, y), new FlowPoint(middle, y), new FlowPoint(middle, reports.top)];
  }

  private cardsOf(grid: Element): FlowBox[] {
    return [...grid.children].map(t => this.boxOf(t));
  }

  private firstRowOf(grid: Element): FlowBox[] {
    const cards = this.cardsOf(grid);
    const top = Math.min(...cards.map(t => t.top));
    return cards.filter(t => t.top === top).sort((t, u) => t.left - u.left);
  }

  private static gapOf(grid: Element): number {
    return TreeFlowLines.pixels(getComputedStyle(grid).columnGap) / 2;
  }

  private static previousOf(element: Element, selector: string): Element | null {
    let sibling = element.previousElementSibling;
    while (!Object.isNull(sibling) && !sibling.matches(selector))
      sibling = sibling.previousElementSibling;
    return sibling;
  }

  private static pixels(value: string): number {
    const parsed = Number.parseFloat(value);
    return Number.isNaN(parsed) ? 0 : parsed;
  }

  private boxOf(element: Element): FlowBox {
    return this.frame.boxOf(element);
  }
}
