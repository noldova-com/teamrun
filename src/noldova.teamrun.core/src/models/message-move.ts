/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MessageMove {
  public readonly messageId: string;
  public readonly from: number;
  public readonly to: number;

  public constructor(messageId: string, from: number, to: number) {
    this.messageId = messageId;
    this.from = from;
    this.to = to;
  }
}
