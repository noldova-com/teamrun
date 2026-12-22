/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ScratchUse {
  public readonly chatId: string;
  public readonly usedAt: string;
  public readonly size: number;
  public readonly isInUse: boolean;

  public constructor(chatId: string, usedAt: string, size: number, isInUse: boolean) {
    this.chatId = chatId;
    this.usedAt = usedAt;
    this.size = size;
    this.isInUse = isInUse;
  }

  public static compare(a: ScratchUse, b: ScratchUse): number {
    return Date.parse(a.usedAt) - Date.parse(b.usedAt);
  }
}
