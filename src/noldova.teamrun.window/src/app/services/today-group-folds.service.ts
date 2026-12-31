/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable } from "@angular/core";

import { Resources } from "../../resources";
import { TodayGroup } from "../enums/today-group";
import { GroupFolds } from "./group-folds";

@Injectable({ providedIn: "root" })
export class TodayGroupFoldsService extends GroupFolds<TodayGroup> {
  public constructor() {
    super(Resources.closedTodayGroupsStorageKey, Object.values(TodayGroup), [TodayGroup.Finished]);
  }
}
