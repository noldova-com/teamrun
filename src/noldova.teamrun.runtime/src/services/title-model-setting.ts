/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IModuleSettings } from "@noldova/desktop.runtime";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { ProviderModel, type ProviderModelList } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class TitleModelSetting {
  public static readerOf(settings: IModuleSettings): () => string {
    return () => {
      const value = settings.read(Resources.titleModelSetting);
      return typeof value === "string" ? value : String.empty;
    };
  }

  public static keeperOf(settings: IModuleSettings): (providerId: string, list: ProviderModelList) => void {
    const read = TitleModelSetting.readerOf(settings);
    return (providerId, list) => {
      const start = `${providerId}${CoreResources.titleModelSeparator}`;
      const value = read();
      if (!value.startsWith(start))
        return;
      const model = value.slice(start.length);
      const exact = ProviderModel.exactIdIn(list.models, model);
      if (exact !== model)
        settings.write(Resources.titleModelSetting, `${start}${exact}`);
    };
  }
}
