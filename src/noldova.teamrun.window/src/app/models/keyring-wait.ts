/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class KeyringWait {
  public static textOf(platform: string, reading: string): string {
    if (platform.startsWith(Resources.windowsPlatformPrefix))
      return reading;
    return platform.startsWith(Resources.macPlatformPrefix) ? Resources.keychainWaiting : Resources.keyringWaiting;
  }
}
