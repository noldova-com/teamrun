/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ChatMemberSettings, type ProviderModelList } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class OfferedSettings {
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings,
    own: ChatMemberSettings = new ChatMemberSettings(null, null)): string | null {
    if (list.partial || list.models.length === 0)
      return null;
    const chosen = settings.model ?? ownModel;
    const model = Object.isNull(chosen) ? list.models.find(t => t.isDefault) : list.models.find(t => t.id === chosen);
    if (Object.isUndefined(model))
      return Object.isNull(settings.model) ? null : Resources.formatModelNotOffered(provider, settings.model, list.models.map(t => t.id));
    const effort = settings.effort ?? own.effort;
    const speed = settings.speed ?? own.speed;
    if (!Object.isNull(effort) && !Object.isNull(model.effortLevels) && !model.effortLevels.includes(effort))
      return Resources.formatEffortNotOffered(model.displayName, effort, model.effortLevels, Object.isNull(settings.effort));
    if (!Object.isNull(speed) && !model.speeds.some(t => t.id === speed))
      return Resources.formatSpeedNotOffered(model.displayName, speed, model.speeds.map(t => t.id), Object.isNull(settings.speed));
    return null;
  }
}
