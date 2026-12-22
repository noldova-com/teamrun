/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TaskReplyPlace {
  public readonly isStartShown: boolean;
  public readonly isReplyShown: boolean;
  public readonly stops: number;
  public readonly rows: readonly string[];

  public constructor(isStartShown: boolean, isReplyShown: boolean, stops: number, rows: readonly string[]) {
    this.isStartShown = isStartShown;
    this.isReplyShown = isReplyShown;
    this.stops = stops;
    this.rows = rows;
  }
}
