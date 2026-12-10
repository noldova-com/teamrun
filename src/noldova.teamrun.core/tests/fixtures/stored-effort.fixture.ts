/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ChatMemberSettings, ChatMemberSettingsParams } from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class StoredEffort {
  public static async ofAsync(host: CoreHost, chatId: string, teammateId: string, settings: ChatMemberSettings): Promise<string | null> {
    const member = await host.engine.setMemberSettingsAsync(new ChatMemberSettingsParams(chatId, teammateId, settings));
    return Object.isNull(member.settings) ? null : member.settings.effort;
  }
}
