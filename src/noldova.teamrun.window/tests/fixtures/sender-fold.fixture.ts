/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SenderFold {
  public readonly expanded: string | null;
  public readonly icon: string | null;
  public readonly isTextShown: boolean;
  public readonly hasEmptyLine: boolean;

  public constructor(expanded: string | null, icon: string | null, isTextShown: boolean, hasEmptyLine: boolean) {
    this.expanded = expanded;
    this.icon = icon;
    this.isTextShown = isTextShown;
    this.hasEmptyLine = hasEmptyLine;
  }

  public static of(toggle: HTMLElement, root: HTMLElement, text: string): SenderFold {
    return new SenderFold(toggle.getAttribute("aria-expanded"), toggle.textContent?.trim() ?? null, (root.textContent ?? String.empty).includes(text),
      root.querySelector(".nol-message-empty") !== null);
  }
}
