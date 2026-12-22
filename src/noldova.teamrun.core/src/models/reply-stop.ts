/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Guid } from "./guid.js";

export class ReplyStop {
  public readonly id: string = Guid.createVersion7().toString();
  public readonly teammateName: string | null;

  public constructor(teammateName: string | null = null) {
    this.teammateName = teammateName;
  }
}
