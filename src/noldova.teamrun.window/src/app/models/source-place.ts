/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { Message } from "@noldova/teamrun.protocol";

export class SourcePlace {
  public constructor(public readonly lineCount: number, public readonly before: Message | null) {
  }
}
