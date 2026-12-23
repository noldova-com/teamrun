/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class KeepShortcut {
  public static current(): string {
    return navigator.platform.startsWith(Resources.macPlatformPrefix) ? Resources.macTreeKeepShortcut : Resources.treeKeepShortcut;
  }
}
