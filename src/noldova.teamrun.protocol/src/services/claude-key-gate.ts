/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class ClaudeKeyGate {
  public static readsDescriptor(version: string | null): boolean {
    const read = Object.isNull(version) ? null : Resources.claudeVersionPattern.exec(version);
    if (Object.isNull(read))
      return false;
    for (const [at, wanted] of Resources.claudeKeyDescriptorParts.entries()) {
      const part = Number(read[at + 1]);
      if (part !== wanted)
        return part > wanted;
    }
    return Object.isUndefined(read[Resources.claudeKeyDescriptorParts.length + 1]);
  }
}
