/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPreparedCommand } from "./i-prepared-command.js";

export interface ICommandStarter {
  refusalOf(command: string): string | null;
  prepareAsync(command: string): Promise<IPreparedCommand>;
}
