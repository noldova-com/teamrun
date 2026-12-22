/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IModuleSettings } from "@noldova/desktop.runtime";
import { ProviderUpdateChoice } from "@noldova/teamrun.core";

import { Resources } from "../resources.js";

export class ProviderUpdatesSetting {
  public static readerOf(settings: IModuleSettings): () => ProviderUpdateChoice {
    return () => settings.read(Resources.providerUpdatesSetting) === ProviderUpdateChoice.Ask ? ProviderUpdateChoice.Ask : ProviderUpdateChoice.Automatically;
  }
}
