/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

export class MovedTeammate {
  public readonly teammate: Teammate;
  public readonly chatModes: ReadonlyMap<string, string>;

  public constructor(teammate: Teammate, chatModes: ReadonlyMap<string, string>) {
    this.teammate = teammate;
    this.chatModes = chatModes;
  }
}
