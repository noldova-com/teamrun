/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CompactMessage } from "./compact-message.js";
import type { PreparedContent } from "./prepared-content.js";

export class PreparedMessage extends CompactMessage {
  public readonly contents: readonly PreparedContent[];

  public constructor(json: string, storedLength: number | null = null, contents: readonly PreparedContent[] = []) {
    super(json, storedLength);
    this.contents = contents;
  }
}
