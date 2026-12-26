/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SemanticVersion } from "@noldova/context.text";

export class ClaudeVersion {
  public static isAtLeast(version: string, first: string): boolean {
    const read = SemanticVersion.tryParseShortened(version);
    return !Object.isNull(read) && read.compareTo(SemanticVersion.parse(first)) >= 0;
  }
}
