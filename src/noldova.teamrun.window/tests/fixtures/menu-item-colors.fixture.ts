/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MenuItemColors {
  private static readonly ICON: string = ".nol-menu-item-icon";

  public readonly text: string;
  public readonly icon: string | null;

  public constructor(text: string, icon: string | null) {
    this.text = text;
    this.icon = icon;
  }

  public static of(item: Element): MenuItemColors {
    const icon = item.querySelector(MenuItemColors.ICON);
    return new MenuItemColors(getComputedStyle(item).color, Object.isNull(icon) ? null : getComputedStyle(icon).color);
  }
}
