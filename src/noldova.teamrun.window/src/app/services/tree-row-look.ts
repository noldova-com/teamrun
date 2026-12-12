/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class TreeRowLook {
  public static paint(element: HTMLElement): void {
    for (const [name, value] of Resources.treeRowLook)
      element.style.setProperty(name, value);
  }

  public static erase(element: HTMLElement): void {
    for (const name of Resources.treeRowLook.keys())
      element.style.removeProperty(name);
  }
}
