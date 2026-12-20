/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class OpenedLook {
  public static ofText(text: Element): readonly string[] {
    const look = getComputedStyle(text);
    return [look.fontSize, look.lineHeight, look.color, look.fontFamily];
  }

  public static ofOutput(call: HTMLElement): readonly unknown[] {
    const area = Required.of(call.querySelector<HTMLElement>(".nol-tool-call-output"));
    const look = getComputedStyle(area);
    const section = Required.of(area.closest<HTMLElement>(".nol-tool-call-section"));
    const heading = Required.of(section.querySelector<HTMLElement>(".nol-tool-call-section-header"));
    const box = section.getBoundingClientRect();
    return [OpenedLook.ofText(area), look.backgroundColor, look.borderRadius, look.maxHeight, look.overflowY, look.padding, look.borderTopWidth,
      heading.textContent.trim(), OpenedLook.ofText(heading), heading.querySelectorAll("button").length,
      [heading.getBoundingClientRect().top - box.top, area.getBoundingClientRect().top - box.top, area.getBoundingClientRect().left - box.left]
        .map(t => Math.round(t))];
  }

  public static room(body: Element): number {
    const texts = Required.of(body.closest("nol-teamrun-history-message")).querySelectorAll(".nol-markdown-paragraph");
    return Math.round(Required.of(texts[texts.length - 1]).getBoundingClientRect().top - body.getBoundingClientRect().bottom);
  }

  public static drop(title: Element, body: Element): number {
    const row = title.getBoundingClientRect();
    return Math.round(body.getBoundingClientRect().top - (row.top + row.height / 2));
  }
}
