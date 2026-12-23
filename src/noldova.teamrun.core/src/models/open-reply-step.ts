/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenReplyStep {
  public readonly messageId: string;
  public readonly position: number;
  public readonly json: string;
  public readonly updatedAt: string;

  public constructor(messageId: string, position: number, json: string, updatedAt: string) {
    this.messageId = messageId;
    this.position = position;
    this.json = json;
    this.updatedAt = updatedAt;
  }
}
