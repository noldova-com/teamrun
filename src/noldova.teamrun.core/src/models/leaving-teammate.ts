/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderUse, Teammate, TeammateFallback } from "@noldova/teamrun.protocol";

export class LeavingTeammate {
  public readonly before: Teammate;
  public readonly after: Teammate;
  public readonly use: ProviderUse;
  public readonly goesOnWith: TeammateFallback | null;
  public readonly chatModes: ReadonlyMap<string, string> | null;

  public constructor(before: Teammate, after: Teammate, use: ProviderUse, goesOnWith: TeammateFallback | null,
    chatModes: ReadonlyMap<string, string> | null = null) {
    this.before = before;
    this.after = after;
    this.use = use;
    this.goesOnWith = goesOnWith;
    this.chatModes = chatModes;
  }
}
