/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { TurnTools } from "@noldova/teamrun.core";
import type { MessageAttachment } from "@noldova/teamrun.protocol";

export interface ILocalTurnOptions {
  readonly mode?: string | null;
  readonly prompt?: string;
  readonly resume?: string | null;
  readonly tools?: TurnTools;
  readonly attachments?: readonly MessageAttachment[];
  readonly instructions?: string;
  readonly effort?: string;
  readonly managed?: boolean;
  readonly address?: string;
  readonly contextWindow?: number;
  readonly isolated?: boolean;
}
