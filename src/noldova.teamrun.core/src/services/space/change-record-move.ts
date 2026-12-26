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
import { SteppedWork } from "../stepped-work.js";
import { SpaceMove } from "./space-move.js";

export class ChangeRecordMove extends SpaceMove {
  public override async moveNextAsync(): Promise<boolean> {
    const [owed] = await this.connection.queryAsync(new SqlQuery(Resources.selectSpaceMoveValue, [Resources.changeMove]));
    if (Object.isUndefined(owed))
      return false;
    const position = owed.readInteger(Resources.valueColumn);
    const end = SteppedWork.endOf(await this.connection.queryAsync(new SqlQuery(Resources.selectChangeMoveRows, [position, Resources.indexStepRows])),
      Resources.spaceMoveBytes);
    if (Object.isNull(end)) {
      await this.connection.executeAsync(new SqlQuery(Resources.forgetSpaceMoveValue, [Resources.changeMove]));
      return false;
    }
    await this.writeAsync(async transaction => {
      const records = await transaction.queryAsync(new SqlQuery(Resources.selectMovedChanges, [position, end]));
      await transaction.executeAsync(new SqlQuery(Resources.deleteMovedChanges, [position, end]));
      for (const record of records)
        await transaction.executeAsync(new SqlQuery(Resources.insertMovedChange, Resources.changeColumns.map(t => record.readValue(t))));
      await transaction.executeAsync(new SqlQuery(Resources.setSpaceMoveValue, [Resources.changeMove, end]));
    });
    return true;
  }
}
