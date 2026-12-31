/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable } from "@angular/core";

import { Resources } from "../../resources";
import { AutomationSection } from "../enums/automation-section";
import { StoredFolds } from "./stored-folds";

@Injectable({ providedIn: "root" })
export class AutomationFoldsService extends StoredFolds<AutomationSection> {
  public constructor() {
    super(Resources.closedAutomationSectionsStorageKey, Object.values(AutomationSection));
  }
}
