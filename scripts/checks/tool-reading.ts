/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ToolReading {
  public readonly text: string;
  public readonly isRead: boolean;
  public readonly isTimedOut: boolean;
  public readonly isStopped: boolean;

  public constructor(text: string, isRead: boolean, isTimedOut: boolean = false, isStopped: boolean = false) {
    this.text = text;
    this.isRead = isRead;
    this.isTimedOut = isTimedOut;
    this.isStopped = isStopped;
  }
}
