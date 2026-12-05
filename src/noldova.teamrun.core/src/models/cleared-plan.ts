/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClearedPlan {
  public readonly messageId: string;
  public readonly chatId: string;
  public readonly planSequence: number;
  public readonly clearedAt: string;

  public constructor(messageId: string, chatId: string, planSequence: number, clearedAt: string) {
    this.messageId = messageId;
    this.chatId = chatId;
    this.planSequence = planSequence;
    this.clearedAt = clearedAt;
  }
}
