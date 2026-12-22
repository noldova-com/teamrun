/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { FlowPoint } from "../../src/app/models/flow-point";
import { PartReads } from "./part-reads.fixture";

export class FlowLine {
  public static readonly selector: string = "path.route, .writing";

  public static all(overlay: ParentNode): HTMLElement[] {
    return [...overlay.querySelectorAll<HTMLElement>(FlowLine.selector)];
  }

  public static stagesOf(overlay: ParentNode): string[] {
    return FlowLine.all(overlay).map(t => (t.getAttribute("class") ?? "").replace("route ", ""));
  }

  public static pointsOf(line: Element): FlowPoint[] {
    if (!line.matches(".writing"))
      return (line.getAttribute("d") ?? "").split(/[ML]/u).map(t => t.trim()).filter(t => !String.isNullOrEmpty(t)).map(t => {
        const [x, y] = t.split(" ").map(Number);
        return new FlowPoint(x ?? Number.NaN, y ?? Number.NaN);
      });
    return [...line.querySelectorAll<HTMLElement>(".segment")].flatMap(({ style }, index) => {
      const start = new FlowPoint(Number.parseFloat(style.left), Number.parseFloat(style.top));
      const angle = Number.parseFloat(style.rotate);
      const length = Number.parseFloat(style.width);
      const end = new FlowPoint(start.x + length * Math.cos(angle), start.y + length * Math.sin(angle));
      return index === 0 ? [start, end] : [end];
    });
  }

  public static isAt(point: FlowPoint | undefined, x: number, y: number): boolean {
    return !Object.isUndefined(point) && Math.hypot(point.x - x, point.y - y) < 0.1;
  }

  public static textOf(line: Element): string {
    return FlowLine.pointsOf(line).map(t => `${FlowLine.round(t.x)} ${FlowLine.round(t.y)}`).join(", ");
  }

  public static colorOf(line: Element): string {
    if (!line.matches(".writing"))
      return getComputedStyle(line).stroke;
    return /rgba?\([^)]*\)/u.exec(getComputedStyle(PartReads.one(line, ".dots")).backgroundImage)?.[0] ?? "none";
  }

  private static round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
