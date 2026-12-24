/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getDebugNode } from "@angular/core";

import "@noldova/context.core";
import { TooltipDirective } from "@noldova/ui.components.angular";

import { PartReadError } from "./part-read-error.fixture";
import { Required } from "./required.fixture";

export class CutTooltip {
  private static readonly shown: string = ".cdk-overlay-container nol-tooltip";

  public static of(host: HTMLElement): string | null {
    const tooltip = Required.of(getDebugNode(host)).injector.get(TooltipDirective, null, { self: true });
    if (Object.isNull(tooltip))
      return null;
    const cut = host.querySelector<HTMLElement>("[data-truncates]") ?? host;
    if (!Object.isNull(CutTooltip.shownAt(tooltip, cut, "60rem")))
      throw new PartReadError("The tooltip shows though its text fits.");
    const look = getComputedStyle(cut);
    return look.overflowX === "hidden" && look.textOverflow === "ellipsis" ? CutTooltip.shownAt(tooltip, cut, "0.5rem") : null;
  }

  private static shownAt(tooltip: TooltipDirective, cut: HTMLElement, width: string): string | null {
    const style = cut.style.cssText;
    cut.style.cssText = `${style}; flex: none; width: ${width}; min-width: 0; max-width: none`;
    try {
      cut.scrollIntoView({ block: "nearest", inline: "nearest" });
      const box = cut.getBoundingClientRect();
      if (!cut.contains(document.elementFromPoint(box.left + Math.min(box.width, 4) / 2, box.top + box.height / 2)))
        throw new PartReadError("The pointer can't reach the text.");
      tooltip.show();
      return tooltip.isShown ? [...document.querySelectorAll(CutTooltip.shown)].at(-1)?.textContent?.trim() ?? null : null;
    }
    finally {
      tooltip.hide();
      cut.style.cssText = style;
    }
  }
}
