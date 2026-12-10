/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ILocalChatServerCall } from "./i-local-chat-server-call.js";

export interface ILocalChatServerAnswer {
  readonly error?: string;
  readonly reasoning?: string;
  readonly text?: string;
  readonly calls?: readonly ILocalChatServerCall[];
}
