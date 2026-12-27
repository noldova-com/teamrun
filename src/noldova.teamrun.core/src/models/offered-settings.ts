/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, ProviderModel, type ProviderModelList, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { SettingRefusal } from "./setting-refusal.js";

export class OfferedSettings {
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings,
    ownEffort: string | null = null, ownSpeed: string | null = null): string | null {
    const refusal = OfferedSettings.settingRefusalOf(provider, list, ownModel, settings, ownEffort, ownSpeed);
    return Object.isNull(refusal) ? null : refusal.reason;
  }

  public static settingRefusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings,
    ownEffort: string | null = null, ownSpeed: string | null = null): SettingRefusal | null {
    if (list.partial || list.models.length === 0)
      return null;
    const chosen = settings.model ?? ownModel;
    const model = ProviderModel.findIn(list.models, chosen);
    if (Object.isUndefined(model))
      return Object.isNull(settings.model) ? null
        : new SettingRefusal(ProtocolResources.modelField, Resources.formatModelNotOffered(provider, settings.model, list.models.map(t => t.id)));
    const effort = settings.usesDefaultEffort ? null : settings.effort ?? ownEffort;
    const speed = settings.usesDefaultSpeed ? null : settings.speed ?? ownSpeed;
    if (!Object.isNull(effort) && !Object.isNull(model.effortLevels) && !model.effortLevels.includes(effort))
      return new SettingRefusal(ProtocolResources.effortField,
        Resources.formatEffortNotOffered(model.displayName, effort, model.effortLevels, Object.isNull(settings.effort)));
    if (!Object.isNull(speed) && !model.speeds.some(t => t.id === speed))
      return new SettingRefusal(ProtocolResources.speedField,
        Resources.formatSpeedNotOffered(model.displayName, speed, model.speeds.map(t => t.id), Object.isNull(settings.speed)));
    return null;
  }
}
