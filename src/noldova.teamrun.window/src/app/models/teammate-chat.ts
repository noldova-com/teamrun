/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TeammateChat {
  public readonly teammate: string | null;
  public readonly chatId: string;

  public constructor(teammate: string | null, chatId: string) {
    this.teammate = teammate;
    this.chatId = chatId;
  }

  public static inSeveral(rows: readonly TeammateChat[]): ReadonlySet<string | null> {
    return new Set(rows.filter(t => rows.some(u => u.teammate === t.teammate && u.chatId !== t.chatId)).map(t => t.teammate));
  }
}
