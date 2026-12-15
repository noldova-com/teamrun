/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IMessagePageRead } from "../interfaces/i-message-page-read.ts";

export type MessagePageReads = IMessagePageRead[];

declare global {
  var messagePageReads: MessagePageReads | undefined;
}
