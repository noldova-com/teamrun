/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import type { JsonObject } from "@noldova/context.json";

import type { PrivateListState } from "../enums/private-list-state.js";
import type { FreedFolder } from "./freed-folder.js";

export class PrivateFolderList {
  public readonly state: PrivateListState;
  public readonly folders: readonly string[];
  public readonly freed: readonly FreedFolder[];
  public readonly fields: JsonObject;

  public constructor(state: PrivateListState, folders: readonly string[] = [], freed: readonly FreedFolder[] = [], fields: JsonObject = {}) {
    this.state = state;
    this.folders = [...folders];
    this.freed = [...freed];
    this.fields = { ...fields };
  }
}
