/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class SizeAudit {
  private static readonly lengths: readonly string[] = ["padding-top", "padding-right", "padding-bottom", "padding-left", "margin-top", "margin-right",
    "margin-bottom", "margin-left", "row-gap", "column-gap", "border-top-left-radius", "width", "height", "min-width", "min-height", "max-width",
    "max-height"];
  private static readonly texts: readonly string[] = ["font-size", "line-height"];
  private static readonly code: string = "pre, .nol-code-block-body, .diff";
  private static readonly foldedCode: string = ".nol-permission-card-code, .raw-output :is(.nol-tool-call-code, .nol-tool-call-output)";
  private static readonly unsized: ReadonlyMap<string, readonly string[]> = new Map([
    [":root > body > div, .nol-mention-backdrop", ["width", "height", "max-width"]],
    [".nol-teamrun-column", ["margin-right"]],
    [".nol-tool-call-toggle", ["padding-top", "padding-bottom"]],
    [".nol-code-block-body", ["max-height"]],
    ["nol-virtual-list", ["height"]]
  ]);
  private static readonly pixels: RegExp = /(-?[\d.]+(?:e-?\d+)?)px/gu;
  private static readonly roundings: number = 0.05;

  private readonly sizes: ReadonlyMap<Element, ReadonlyMap<string, string>>;

  private constructor(sizes: ReadonlyMap<Element, ReadonlyMap<string, string>>) {
    this.sizes = sizes;
  }

  public static read(root: Element): SizeAudit {
    const shown = [root, ...root.querySelectorAll("*")].filter(t => t instanceof HTMLElement && t.getClientRects().length > 0 && t.clientWidth !== 1);
    return new SizeAudit(new Map(shown.map(t => [t, SizeAudit.sizesOf(t)])));
  }

  public get count(): number {
    return this.sizes.size;
  }

  public notGrownFrom(before: SizeAudit, scale: number): readonly string[] {
    const gone = [...before.sizes.keys()].filter(t => !this.sizes.has(t)).map(t => `${SizeAudit.nameOf(t)} is gone`);
    return [...gone, ...[...this.sizes].flatMap(([element, sizes]) => {
      const earlier = before.sizes.get(element);
      return Object.isUndefined(earlier) ? [`${SizeAudit.nameOf(element)} is new`] : [...sizes]
        .filter(([name, size]) => !SizeAudit.isGrown(name, String(earlier.get(name)), size, SizeAudit.isCodes(element, name) ? 1 : scale))
        .map(([name, size]) => `${SizeAudit.nameOf(element)} ${name} ${String(earlier.get(name))} -> ${size}`);
    })];
  }

  private static sizesOf(element: Element): ReadonlyMap<string, string> {
    const style = element.computedStyleMap();
    const texts = [...element.childNodes].some(t => t instanceof Text && t.data.trim().length > 0) ? SizeAudit.texts : [];
    const unsized = [...SizeAudit.unsized].flatMap(([selector, names]) => element.matches(selector) ? names : []);
    const sizes = new Map<string, string>();
    for (const name of [...texts, ...SizeAudit.lengths].filter(t => !unsized.includes(t)))
      sizes.set(name, String(style.get(name)));
    return sizes.set("border-top-width", getComputedStyle(element).borderTopWidth);
  }

  private static isCodes(element: Element, name: string): boolean {
    return SizeAudit.texts.includes(name) && !Object.isNull(element.closest(SizeAudit.code))
      || name === "max-height" && element.matches(SizeAudit.foldedCode);
  }

  private static isGrown(name: string, before: string, after: string, scale: number): boolean {
    const grown = SizeAudit.pixelsOf(before).map(t => name === "border-top-width" ? Math.min(t, 1) + Math.floor(Math.max(0, t * scale - 1)) : t * scale);
    const sizes = SizeAudit.pixelsOf(after);
    return before.replace(SizeAudit.pixels, "px") === after.replace(SizeAudit.pixels, "px")
      && sizes.every((t, index) => Math.abs(t - Number(grown[index])) <= SizeAudit.roundings);
  }

  private static pixelsOf(size: string): readonly number[] {
    return [...size.matchAll(SizeAudit.pixels)].map(t => Number(t[1]));
  }

  private static nameOf(element: Element): string {
    return `${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""}`;
  }
}
