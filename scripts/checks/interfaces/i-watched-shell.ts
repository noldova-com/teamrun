/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IWatchedShell {
  readonly pid: number | undefined;
  readonly readyAsync: Promise<boolean>;
  stop(): void;
}
