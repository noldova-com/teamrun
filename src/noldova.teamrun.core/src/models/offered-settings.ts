/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ChatMemberSettings, ProviderModelList } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class OfferedSettings {
  public static refusalOf(provider: string, list: ProviderModelList, ownModel: string | null, settings: ChatMemberSettings,
    ownEffort: string | null = null, ownSpeed: string | null = null): string | null {
    if (list.partial || list.models.length === 0)
      return null;
    const chosen = settings.model ?? ownModel;
    const model = Object.isNull(chosen) ? list.models.find(t => t.isDefault) : list.models.find(t => t.id === chosen);
    if (Object.isUndefined(model))
      return Object.isNull(settings.model) ? null : Resources.formatModelNotOffered(provider, settings.model, list.models.map(t => t.id));
    const effort = settings.effort ?? ownEffort;
    const speed = settings.speed ?? ownSpeed;
    if (!Object.isNull(effort) && !Object.isNull(model.effortLevels) && !model.effortLevels.includes(effort))
      return Resources.formatEffortNotOffered(model.displayName, effort, model.effortLevels, Object.isNull(settings.effort));
    if (!Object.isNull(speed) && !model.speeds.some(t => t.id === speed))
      return Resources.formatSpeedNotOffered(model.displayName, speed, model.speeds.map(t => t.id), Object.isNull(settings.speed));
    return null;
  }
}
