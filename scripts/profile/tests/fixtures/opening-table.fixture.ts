/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IOpeningSight } from "../../interfaces/i-opening-sight.ts";
import { OpeningBuilds } from "../../opening-builds.ts";
import { OpeningChat } from "../../opening-chat.ts";
import { OpeningTable } from "../../opening-table.ts";
import { OpeningSight } from "./opening-sight.fixture.ts";

export class OpeningTableFixture {
  public static with(chat: OpeningChat, action: string, released: number | null, current: number | null): OpeningTable {
    return OpeningTableFixture.withSights(chat, action, new OpeningSight(released), new OpeningSight(current));
  }

  public static withSights(chat: OpeningChat, action: string, released: IOpeningSight, current: IOpeningSight): OpeningTable {
    const table = new OpeningTable("0.0.37");
    for (const each of OpeningChat.ALL)
      for (const t of OpeningTable.actionsOf(each)) {
        const isChosen = each === chat && t === action;
        for (const build of OpeningBuilds.NUMBERS) {
          table.add(true, build, each, t, isChosen ? released : new OpeningSight(200));
          table.add(false, build, each, t, isChosen ? current : new OpeningSight(210));
        }
      }
    return table;
  }
}
