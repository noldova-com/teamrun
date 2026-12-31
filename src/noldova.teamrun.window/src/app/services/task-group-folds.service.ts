/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable } from "@angular/core";

import { Resources } from "../../resources";
import { TaskGroup } from "../enums/task-group";
import { GroupFolds } from "./group-folds";

@Injectable({ providedIn: "root" })
export class TaskGroupFoldsService extends GroupFolds<TaskGroup> {
  public constructor() {
    super(Resources.closedTaskGroupsStorageKey, Object.values(TaskGroup), []);
  }
}
