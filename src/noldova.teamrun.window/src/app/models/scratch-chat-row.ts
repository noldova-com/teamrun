/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ScratchChatRow {
  public readonly chatId: string;
  public readonly title: string;
  public readonly place: string | null;
  public readonly size: number | null;
  public readonly used: string;

  public constructor(chatId: string, title: string, place: string | null, size: number | null, used: string) {
    this.chatId = chatId;
    this.title = title;
    this.place = place;
    this.size = size;
    this.used = used;
  }

  public static compare(first: ScratchChatRow, second: ScratchChatRow): number {
    return (second.size ?? -1) - (first.size ?? -1) || first.title.localeCompare(second.title);
  }
}
