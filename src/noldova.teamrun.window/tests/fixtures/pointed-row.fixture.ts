/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";

export class PointedRow {
  private static readonly TOLERANCE: number = 0.05;

  public static applyLook(): void {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    onTestFinished(() => AppearanceFixture.reset());
  }

  public static async changesAsync(row: HTMLElement): Promise<readonly string[]> {
    if (getComputedStyle(row).getPropertyValue("--nol-row-height").length === 0)
      return ["The kit's look isn't applied."];
    row.scrollIntoView({ block: "nearest", inline: "nearest" });
    (await AppearanceFixture.parkPointerAsync()).remove();
    await PointedRow.settleAsync(row);
    const parts = PointedRow.partsOf(row);
    if (!parts.some(t => PointedRow.textNodesOf(t).length > 0))
      return ["The row shows no text."];
    const before = parts.map(t => PointedRow.edgesOf(t, row));

    await PointerFixture.hoverAsync(row);
    await PointedRow.settleAsync(row);
    const changes = row.matches(":hover") ? [] : ["The pointer isn't over the row."];
    for (const [index, part] of parts.entries()) {
      const name = PointedRow.nameOf(part);
      if (!part.isConnected || !PointedRow.isShown(part)) {
        changes.push(`gone: ${name}`);
        continue;
      }
      const [then, now] = [before[index] ?? [], PointedRow.edgesOf(part, row)];
      if (then.length !== now.length || now.some((t, i) => Math.abs(t - (then[i] ?? Number.NaN)) > PointedRow.TOLERANCE))
        changes.push(`moved: ${name} from ${then.join()} to ${now.join()}`);
      for (const button of row.querySelectorAll("button, [role=button]"))
        if (!button.contains(part) && !part.contains(button) && PointedRow.isShown(button) && PointedRow.covers(button, part))
          changes.push(`covered: ${name} by ${button.getAttribute("aria-label") ?? button.className}`);
    }
    return changes;
  }

  private static partsOf(row: HTMLElement): readonly Element[] {
    return [row, ...row.querySelectorAll("*")].filter(t => (PointedRow.textNodesOf(t).length > 0 || PointedRow.isIcon(t)) && PointedRow.isShown(t));
  }

  private static textNodesOf(element: Element): readonly Node[] {
    return element instanceof HTMLElement ? [...element.childNodes].filter(t => t.nodeType === Node.TEXT_NODE && (t.textContent ?? "").trim().length > 0) : [];
  }

  private static isIcon(element: Element): boolean {
    if (element instanceof SVGSVGElement || element instanceof HTMLImageElement)
      return true;
    const style = getComputedStyle(element);
    return element instanceof HTMLElement && element.childNodes.length === 0
      && (style.maskImage !== "none" || style.backgroundImage !== "none" || style.backgroundColor !== "rgba(0, 0, 0, 0)");
  }

  private static isShown(element: Element): boolean {
    const box = element.getBoundingClientRect();
    return element.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && box.width > 1 && box.height > 1;
  }

  private static covers(button: Element, part: Element): boolean {
    const [box, clip] = [button.getBoundingClientRect(), part.getBoundingClientRect()];
    const drawn = PointedRow.textNodesOf(part).flatMap(t => [...PointedRow.rangeOf(t).getClientRects()]);
    return (drawn.length > 0 ? drawn : [clip]).some(t => {
      const [left, right] = [Math.max(box.left, clip.left, t.left), Math.min(box.right, clip.right, t.right)];
      const [top, bottom] = [Math.max(box.top, clip.top, t.top), Math.min(box.bottom, clip.bottom, t.bottom)];
      if (right - left <= 0.5 || bottom - top <= 0.5)
        return false;
      const stack = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
      const at = stack.findIndex(u => button.contains(u));
      return at >= 0 && (!stack.includes(part) || at < stack.indexOf(part));
    });
  }

  private static edgesOf(part: Element, row: HTMLElement): readonly number[] {
    const boxes = [part.getBoundingClientRect(), ...PointedRow.textNodesOf(part).map(t => PointedRow.rangeOf(t).getBoundingClientRect())];
    return [...boxes.flatMap(t => [t.left, t.top, t.right, t.bottom]), ...PointedRow.roomOf(part, row)].map(t => Math.round(t * 100) / 100);
  }

  private static roomOf(part: Element, row: HTMLElement): readonly number[] {
    let holder = part;
    while (holder !== row && holder.parentElement !== null && getComputedStyle(holder).overflowX === "visible")
      holder = holder.parentElement;
    const [box, style] = [holder.getBoundingClientRect(), getComputedStyle(holder)];
    return [box.left + parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft), box.right - parseFloat(style.borderRightWidth) - parseFloat(style.paddingRight)];
  }

  private static rangeOf(node: Node): Range {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range;
  }

  private static nameOf(element: Element): string {
    return `${element.getAttribute("class") ?? element.localName} "${(element.textContent ?? "").trim().slice(0, 40)}"`;
  }

  private static async settleAsync(row: HTMLElement): Promise<void> {
    await PointedRow.frameAsync();
    for (const animation of row.getAnimations({ subtree: true }))
      if (Number.isFinite(animation.effect?.getComputedTiming().endTime))
        animation.finish();
    await PointedRow.frameAsync();
  }

  private static frameAsync(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
  }
}
