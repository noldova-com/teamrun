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

// Points at a row and reads whether its text, icons, counts and times stay where they were, whole and with no button over them.
export class PointedRow {
  private static readonly TOLERANCE: number = 0.05;

  // Without the kit's look its measures are missing, and a row's buttons stand where no person sees them.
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
    const texts = PointedRow.textsOf(row);
    if (texts.length === 0)
      return ["The row shows no text."];
    const before = texts.map(t => PointedRow.edgesOf(t));

    await PointerFixture.hoverAsync(row);
    await PointedRow.settleAsync(row);
    const changes = row.matches(":hover") ? [] : ["The pointer isn't over the row."];
    for (const [index, text] of texts.entries()) {
      const name = PointedRow.nameOf(text);
      if (!text.isConnected || !PointedRow.isShown(text)) {
        changes.push(`gone: ${name}`);
        continue;
      }
      const after = PointedRow.edgesOf(text);
      if (after.some((t, i) => Math.abs(t - (before[index]?.[i] ?? Number.NaN)) > PointedRow.TOLERANCE))
        changes.push(`moved: ${name} from ${before[index]?.join()} to ${after.join()}`);
      for (const button of row.querySelectorAll("button, [role=button]"))
        if (!button.contains(text) && !text.contains(button) && PointedRow.isShown(button) && PointedRow.covers(button, text))
          changes.push(`covered: ${name} by ${button.getAttribute("aria-label") ?? button.className}`);
    }
    return changes;
  }

  private static textsOf(row: HTMLElement): readonly HTMLElement[] {
    return [row, ...row.querySelectorAll<HTMLElement>("*")]
      .filter(t => [...t.childNodes].some(n => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0) && PointedRow.isShown(t));
  }

  private static isShown(element: Element): boolean {
    const box = element.getBoundingClientRect();
    return element.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && box.width > 1 && box.height > 1;
  }

  // A row's own full-width button lies under its text, and a button beside the text lies over it. A cut text ends where its box does.
  private static covers(button: Element, text: Element): boolean {
    const [box, clip] = [button.getBoundingClientRect(), text.getBoundingClientRect()];
    const range = document.createRange();
    range.selectNodeContents(text);
    return [...range.getClientRects()].some(t => {
      const [left, right] = [Math.max(box.left, clip.left, t.left), Math.min(box.right, clip.right, t.right)];
      const [top, bottom] = [Math.max(box.top, clip.top, t.top), Math.min(box.bottom, clip.bottom, t.bottom)];
      if (right - left <= 0.5 || bottom - top <= 0.5)
        return false;
      const stack = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
      const at = stack.findIndex(u => button.contains(u));
      return at >= 0 && (!stack.includes(text) || at < stack.indexOf(text));
    });
  }

  private static edgesOf(element: Element): readonly number[] {
    const box = element.getBoundingClientRect();
    return [box.left, box.top, box.right, box.bottom].map(t => Math.round(t * 100) / 100);
  }

  private static nameOf(element: Element): string {
    return `${element.className || element.localName} "${(element.textContent ?? "").trim().slice(0, 40)}"`;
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
