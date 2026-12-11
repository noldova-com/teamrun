/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class RightClick {
  public static on(element: HTMLElement): MouseEvent {
    const bounds = element.getBoundingClientRect();
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2, clientX: bounds.left + 2, clientY: bounds.top + 2 });
    element.dispatchEvent(event);
    return event;
  }

  public static menuRows(): string[] {
    return [...document.querySelectorAll("[nol-menu-item]")].map(t => Required.of(t.textContent).trim());
  }
}
