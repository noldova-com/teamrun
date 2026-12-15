/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Typography, TypographyPainter } from "@noldova/ui.components.angular";

export class SizeAudit {
  private static readonly lengths: readonly string[] = ["padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-bottom",
    "row-gap", "column-gap", "border-top-left-radius", "min-height"];
  private static readonly texts: readonly string[] = ["font-size", "line-height"];
  private static readonly code: string = "pre, .nol-code-block-body, .nol-diff-view";
  private static readonly smallestText: number = 12;
  private static readonly smallestTarget: number = 24;
  private static readonly roundings: number = 0.05;
  private static readonly borders: number = 2;

  private readonly sizes: ReadonlyMap<Element, ReadonlyMap<string, string>>;

  private constructor(sizes: ReadonlyMap<Element, ReadonlyMap<string, string>>) {
    this.sizes = sizes;
  }

  public static paint(messageSize: number): void {
    TypographyPainter.paint(document.documentElement, new Typography(13, messageSize));
  }

  public static read(root: Element): SizeAudit {
    const shown = [root, ...root.querySelectorAll("*")].filter(t => t instanceof HTMLElement && t.getClientRects().length > 0 && t.clientWidth !== 1);
    return new SizeAudit(new Map(shown.map(t => {
      const style = getComputedStyle(t);
      const icon = t.matches(".material-symbols-rounded") ? ["width", "height"] : [];
      const texts = [...t.childNodes].some(u => u instanceof Text && u.data.trim().length > 0) ? SizeAudit.texts : [];
      return [t, new Map([...texts, ...SizeAudit.lengths, ...icon].map(u => [u, style.getPropertyValue(u)]))];
    })));
  }

  public get count(): number {
    return this.sizes.size;
  }

  public notGrownFrom(before: SizeAudit, scale: number): readonly string[] {
    return [...this.sizes].flatMap(([element, sizes]) => {
      const earlier = before.sizes.get(element);
      return Object.isUndefined(earlier) ? [`${SizeAudit.nameOf(element)} is new`] : [...sizes]
        .filter(([name, size]) => !SizeAudit.isGrown(element, name, String(earlier.get(name)), size, scale))
        .map(([name, size]) => `${SizeAudit.nameOf(element)} ${name} ${String(earlier.get(name))} -> ${size}`);
    });
  }

  private static isGrown(element: Element, name: string, before: string, after: string, scale: number): boolean {
    if (!before.endsWith("px") || !after.endsWith("px") || SizeAudit.texts.includes(name) && element.closest(SizeAudit.code) !== null)
      return before === after;
    const size = Number.parseFloat(before);
    const isFont = name === "font-size";
    const grown = isFont && !element.matches("code") ? Math.max(size * scale, Math.min(size, SizeAudit.smallestText)) : size * scale;
    const rest = SizeAudit.borders * Math.abs(scale - 1) + SizeAudit.smallestTarget * Math.max(0, 1 - scale);
    return Math.abs(Number.parseFloat(after) - grown) <= SizeAudit.roundings + (isFont ? 0 : rest);
  }

  private static nameOf(element: Element): string {
    return `${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""}`;
  }
}
