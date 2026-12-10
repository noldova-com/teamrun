/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, type ProviderModelList, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { SettingRefusal } from "./setting-refusal.js";

export class OfferedSettings {
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings): string | null {
    const refusal = OfferedSettings.settingRefusalOf(provider, list, ownModel, settings);
    return Object.isNull(refusal) ? null : refusal.reason;
  }

  public static settingRefusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings): SettingRefusal | null {
    if (list.partial || list.models.length === 0)
      return null;
    const chosen = settings.model ?? ownModel;
    const model = list.models.find(t => t.matches(chosen));
    if (Object.isUndefined(model))
      return Object.isNull(settings.model) ? null
        : new SettingRefusal(ProtocolResources.modelField, Resources.formatModelNotOffered(provider, settings.model, list.models.map(t => t.id)));
    if (!Object.isNull(settings.effort) && !Object.isNull(model.effortLevels) && !model.effortLevels.includes(settings.effort))
      return new SettingRefusal(ProtocolResources.effortField, Resources.formatEffortNotOffered(model.displayName, settings.effort, model.effortLevels));
    if (!Object.isNull(settings.speed) && !model.speeds.some(t => t.id === settings.speed))
      return new SettingRefusal(ProtocolResources.speedField, Resources.formatSpeedNotOffered(model.displayName, settings.speed, model.speeds.map(t => t.id)));
    return null;
  }
}
