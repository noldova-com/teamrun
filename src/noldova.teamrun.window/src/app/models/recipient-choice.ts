/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMemberSettings } from "@noldova/teamrun.protocol";

export class RecipientChoice {
  public readonly teammateId: string;
  public readonly settings: ChatMemberSettings | null;
  public readonly mode: string | null;
  public readonly followedMode: string | null;

  public constructor(teammateId: string, settings: ChatMemberSettings | null, mode: string | null, followedMode: string | null) {
    this.teammateId = teammateId;
    this.settings = settings;
    this.mode = mode;
    this.followedMode = followedMode;
  }
}
