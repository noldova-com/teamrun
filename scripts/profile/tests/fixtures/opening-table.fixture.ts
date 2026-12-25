/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IOpeningSight } from "../../interfaces/i-opening-sight.ts";
import { OpeningChat } from "../../opening-chat.ts";
import { OpeningTable } from "../../opening-table.ts";

export class OpeningTableFixture {
  public static with(chat: OpeningChat, action: string, released: number | null, current: number | null): OpeningTable {
    return OpeningTableFixture.withSights(chat, action, OpeningTableFixture.sightAt(released), OpeningTableFixture.sightAt(current));
  }

  public static withSights(chat: OpeningChat, action: string, released: IOpeningSight, current: IOpeningSight): OpeningTable {
    const table = new OpeningTable("0.0.37");
    for (const each of OpeningChat.ALL)
      for (const t of OpeningTable.actionsOf(each)) {
        const isChosen = each === chat && t === action;
        table.add(true, each, t, isChosen ? released : OpeningTableFixture.sightAt(200));
        table.add(false, each, t, isChosen ? current : OpeningTableFixture.sightAt(210));
      }
    return table;
  }

  private static sightAt(shown: number | null): IOpeningSight {
    return { shown, last: shown, changes: 0 };
  }
}
