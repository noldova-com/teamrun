/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";

import { Resources } from "../../resources.js";
import { SpaceMove } from "./space-move.js";

export class SpaceReturn extends SpaceMove {
  public override async moveNextAsync(): Promise<boolean> {
    const free = await this.countAsync();
    if (free === 0)
      return false;
    await this.writeAsync(async transaction => {
      await transaction.queryAsync(new SqlQuery(Resources.formatVacuumStep(Math.min(free, Resources.spaceReturnPages))));
    });
    return await this.countAsync() < free;
  }

  private async countAsync(): Promise<number> {
    const [row] = await this.connection.queryAsync(new SqlQuery(Resources.selectReturnablePages));
    return row?.readInteger(Resources.countColumn) ?? 0;
  }
}
