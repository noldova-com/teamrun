/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OfferedSettings } from "@noldova/teamrun.core";
import type { ChatMemberSettings, ProviderModelList } from "@noldova/teamrun.protocol";

export class OfferedSettingsCase {
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings): string {
    return String(OfferedSettings.refusalOf(provider, list, ownModel, settings));
  }
}
