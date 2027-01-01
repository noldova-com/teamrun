/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import type { Message } from "@noldova/teamrun.protocol";

export interface ILightRow {
  readonly id: string;
  readonly sequence: number;
  readonly isFolded: boolean;
  readonly closesLine: boolean;
  readonly mayBeLight: boolean;
  readonly lacksCopy: boolean;
  readonly isCopied: boolean;
  readonly length: number;
  readonly height: number;
  readonly whole: DataRecord | null;
  lightRecord(): DataRecord;
  lightOf(message: Message): Message;
}
