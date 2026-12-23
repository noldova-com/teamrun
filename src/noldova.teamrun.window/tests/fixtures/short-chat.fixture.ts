/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class ShortChat {
  public static expectSendInside(chat: HTMLElement): void {
    const part = (selector: string): Element => Required.of(chat.querySelector(selector));
    const bounds = chat.getBoundingClientRect();
    const flags = part("nol-teamrun-person-flags .flags").getBoundingClientRect();
    const card = part(".nol-teamrun-composer-card").getBoundingClientRect();
    const send = part(".nol-teamrun-composer-send");
    const { left, top, width, height } = send.getBoundingClientRect();

    expect(flags.top).toBeGreaterThanOrEqual(bounds.top);
    expect(card.top).toBeGreaterThanOrEqual(flags.bottom);
    expect(card.bottom).toBeLessThanOrEqual(bounds.bottom);
    expect(send.contains(document.elementFromPoint(left + width / 2, top + height / 2))).toBe(true);
  }
}
