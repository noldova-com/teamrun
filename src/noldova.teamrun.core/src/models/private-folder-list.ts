/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PrivateListState } from "../enums/private-list-state.js";

export class PrivateFolderList {
  public readonly state: PrivateListState;
  public readonly folders: readonly string[];

  public constructor(state: PrivateListState, folders: readonly string[] = []) {
    this.state = state;
    this.folders = [...folders];
  }
}
