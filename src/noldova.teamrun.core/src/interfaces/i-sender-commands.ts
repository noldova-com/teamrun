/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BackgroundTask, CommandStartParams } from "@noldova/teamrun.protocol";

import type { CommandAsk } from "../models/command-ask.js";

export interface ISenderCommands {
  startAskedCommandAsync(params: CommandStartParams, signal: AbortSignal, askAsync: (ask: CommandAsk) => Promise<void>): Promise<BackgroundTask>;
}
