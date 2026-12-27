/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

import type { ILocalChatServerCall } from "./i-local-chat-server-call.js";

export interface ILocalChatServerAnswer {
  readonly error?: string;
  readonly status?: number;
  readonly events?: readonly JsonObject[];
  readonly raw?: string;
  readonly reasoning?: string;
  readonly text?: string;
  readonly calls?: readonly ILocalChatServerCall[];
}
