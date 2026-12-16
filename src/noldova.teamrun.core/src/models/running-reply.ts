/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RunningReply {
  public readonly messageId: string;
  public readonly teammate: string;

  public constructor(messageId: string, teammate: string) {
    this.messageId = messageId;
    this.teammate = teammate;
  }
}
