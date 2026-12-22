/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleSettings } from "@noldova/desktop.runtime";
import { Resources as ProviderResources } from "@noldova/teamrun.providers";

import { Resources } from "../resources.js";

export class ReplyStepLimitSetting {
  public static readerOf(settings: IModuleSettings): () => number | null {
    return () => {
      const value = settings.read(Resources.replyStepLimitSetting);
      return Object.isNull(value) || typeof value === "number" ? value : ProviderResources.claudeStepLimit;
    };
  }
}
