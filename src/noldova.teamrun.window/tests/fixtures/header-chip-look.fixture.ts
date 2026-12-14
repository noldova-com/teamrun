/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class HeaderChipLook {
  public static expectAsTime(message: HTMLElement): void {
    const header = Required.of(message.querySelector<HTMLElement>(".nol-message-header"));
    const chip = Required.of(header.querySelector<HTMLElement>("nol-chip"));
    const text = Required.of(chip.querySelector<HTMLElement>(".nol-chip-text"));
    const time = Required.of(header.querySelector<HTMLElement>(".nol-message-time"));
    const author = Required.of(header.querySelector<HTMLElement>(".nol-message-author"));
    expect(getComputedStyle(text).fontSize).toBe(getComputedStyle(time).fontSize);
    const line = HeaderChipLook.baselineOf(text);
    expect(Math.abs(HeaderChipLook.baselineOf(time) - line)).toBeLessThan(0.1);
    expect(Math.abs(HeaderChipLook.baselineOf(author) - line)).toBeLessThanOrEqual(1.1);
    const height = header.getBoundingClientRect().height;
    chip.style.display = "none";
    expect(header.getBoundingClientRect().height).toBe(height);
    chip.style.removeProperty("display");
  }

  public static baselineOf(element: HTMLElement): number {
    const probe = document.createElement("span");
    probe.style.display = "inline-block";
    element.append(probe);
    const line = probe.getBoundingClientRect().bottom;
    probe.remove();
    return line;
  }
}
