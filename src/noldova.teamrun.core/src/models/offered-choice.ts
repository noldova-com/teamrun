/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { type ChatMemberSettings, type ModelNames, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class OfferedChoice {
  public readonly settings: ChatMemberSettings;
  public readonly model: string | null;
  public readonly effort: string | null;
  public readonly speed: string | null;

  public constructor(settings: ChatMemberSettings, ownModel: string | null, names: ModelNames) {
    const model = settings.model ?? ownModel;
    this.settings = settings;
    this.model = Object.isNull(settings.model) ? null : names.modelName(settings.model);
    this.effort = Object.isNull(settings.effort) ? null : names.effortName(model, settings.effort);
    this.speed = Object.isNull(settings.speed) ? null : names.speedName(model, settings.speed);
  }

  public get isDefault(): boolean {
    return Object.isNull(this.model) && Object.isNull(this.effort) && Object.isNull(this.speed);
  }

  public toNames(): JsonObject {
    return { [ProtocolResources.modelField]: this.model, [ProtocolResources.effortField]: this.effort, [ProtocolResources.speedField]: this.speed };
  }
}
