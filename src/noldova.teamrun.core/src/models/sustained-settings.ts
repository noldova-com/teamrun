/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { RequestedSettings, TeammateFallback } from "@noldova/teamrun.protocol";

import type { MoveNote } from "./move-note.js";

export class SustainedSettings {
  public readonly requested: RequestedSettings;
  public readonly note: MoveNote | null;
  public readonly entry: TeammateFallback | null;

  public constructor(requested: RequestedSettings, note: MoveNote | null, entry: TeammateFallback | null) {
    this.requested = requested;
    this.note = note;
    this.entry = entry;
  }
}
