/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SecondClick {
  private static readonly count: number = 2;

  public static watch(page: Document, action: () => void): void {
    page.addEventListener("click", event => {
      if (event.detail !== SecondClick.count)
        return;
      event.preventDefault();
      event.stopPropagation();
      action();
    }, { capture: true, once: true });
  }
}
