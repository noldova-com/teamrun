/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OwnCorners {
  private static readonly scrolls: readonly string[] = ["auto", "scroll"];
  private static readonly depth = 6;
  private static readonly verticalEnds: readonly (readonly [string, string])[] = [["Top", "Right"], ["Bottom", "Right"]];
  private static readonly horizontalEnds: readonly (readonly [string, string])[] = [["Bottom", "Left"], ["Bottom", "Right"]];

  public static roundedEndsOf(box: HTMLElement, isVertical: boolean): number {
    const style = getComputedStyle(box);
    const rect = box.getBoundingClientRect();
    const ends = isVertical ? OwnCorners.verticalEnds : OwnCorners.horizontalEnds;
    let rounded = 0;

    expect(OwnCorners.scrolls, `${box.className} scrolls by itself`).toContain(isVertical ? style.overflowY : style.overflowX);

    for (const [block, inline] of ends) {
      const own = Number.parseFloat(style.getPropertyValue(`border-${block.toLowerCase()}-${inline.toLowerCase()}-radius`));
      const x = inline === "Right" ? rect.right : rect.left;
      const y = block === "Top" ? rect.top : rect.bottom;
      let frame: HTMLElement | null = box.parentElement;
      let isRounded = own > 0;

      for (let depth = 0; frame !== null && depth < OwnCorners.depth; depth++) {
        const outer = OwnCorners.cornerRadius(frame, block, inline, x, y);
        const clips = getComputedStyle(frame).overflow !== "visible";

        if (outer > 0 && clips) {
          isRounded = true;
        }
        else {
          expect(own, `${box.className} rounds its ${block} ${inline} corner as its frame ${frame.className} does`).toBeGreaterThanOrEqual(outer - 1);
        }
        frame = frame.parentElement;
      }

      if (isRounded) {
        rounded++;
      }
    }

    return rounded;
  }

  private static cornerRadius(frame: HTMLElement, block: string, inline: string, x: number, y: number): number {
    const style = getComputedStyle(frame);
    const rect = frame.getBoundingClientRect();
    const sideX = Number.parseFloat(style.getPropertyValue(`border-${inline.toLowerCase()}-width`));
    const sideY = Number.parseFloat(style.getPropertyValue(`border-${block.toLowerCase()}-width`));
    const innerX = inline === "Right" ? rect.right - sideX : rect.left + sideX;
    const innerY = block === "Top" ? rect.top + sideY : rect.bottom - sideY;

    if (Math.abs(innerX - x) > 1 || Math.abs(innerY - y) > 1) {
      return 0;
    }

    return Number.parseFloat(style.getPropertyValue(`border-${block.toLowerCase()}-${inline.toLowerCase()}-radius`)) - Math.max(sideX, sideY);
  }
}
