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

import { Required } from "./required.fixture";

export class CutTooltip {
  public static of(host: HTMLElement): string | null {
    const tooltip = Required.of(getDebugNode(host)).injector.get(TooltipDirective, null, { self: true });
    const look = getComputedStyle(host.querySelector<HTMLElement>("[data-truncates]") ?? host);
    return tooltip?.isTruncatedOnly() === true && look.overflowX === "hidden" && look.textOverflow === "ellipsis" ? tooltip.text() : null;
  }
}
