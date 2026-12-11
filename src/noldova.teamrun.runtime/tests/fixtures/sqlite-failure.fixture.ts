/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SqliteFailure extends Error {
  public readonly code: string = "ERR_SQLITE_ERROR";
}
