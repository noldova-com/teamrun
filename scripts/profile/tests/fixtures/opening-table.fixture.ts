/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OpeningChat } from "../../opening-chat.ts";
import { OpeningTable } from "../../opening-table.ts";

export class OpeningTableFixture {
  private static readonly ACTIONS: readonly string[] = [OpeningTable.FIRST, OpeningTable.AGAIN, OpeningTable.JUMP];

  public static with(chat: OpeningChat, action: string, released: number | null, current: number | null): OpeningTable {
    const table = new OpeningTable("0.0.37");
    for (const each of OpeningChat.ALL)
      for (const t of OpeningTableFixture.ACTIONS) {
        const isChosen = each === chat && t === action;
        table.add(true, each, t, isChosen ? released : 200);
        table.add(false, each, t, isChosen ? current : 210);
      }
    return table;
  }
}
