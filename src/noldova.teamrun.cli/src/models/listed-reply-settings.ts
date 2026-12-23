/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { type ChatReplySettings, type Provider, RequestedSettings, type Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ListedReplySettings {
  public readonly settings: ChatReplySettings;
  public readonly teammate: Teammate | null;
  public readonly name: string;
  public readonly provider: string;

  public constructor(settings: ChatReplySettings, teammates: readonly Teammate[], providers: readonly Provider[]) {
    this.settings = settings;
    this.teammate = teammates.find(t => t.id === settings.teammateId) ?? null;
    this.name = this.teammate?.name ?? settings.teammateId ?? Resources.defaultTeammate;
    this.provider = providers.find(t => t.id === settings.providerId)?.label ?? settings.requested.kind;
  }

  public get isOwn(): boolean {
    const { providerId, requested, chosen, unavailableModel, ran } = this.settings;
    if (Object.isNull(this.teammate) || this.teammate.providerId !== providerId || chosen.length > 0 || unavailableModel || !Object.isNull(ran))
      return false;
    return JSON.stringify(requested.toJson()) === JSON.stringify(ListedReplySettings.ownOf(this.teammate, requested.kind).toJson());
  }

  public static ownOf(teammate: Teammate, kind: string): RequestedSettings {
    return new RequestedSettings(kind, teammate.model, teammate.effort, teammate.speed, teammate.mode, false, teammate.contextWindow);
  }

  public toJson(): JsonObject {
    const { teammateId, requested, chosen, unavailableModel, ran } = this.settings;
    const values = { [Resources.modelField]: requested.model, [Resources.effortField]: requested.effort, [Resources.speedField]: requested.speed,
      [Resources.chosenContextWindowField]: requested.contextWindow, [Resources.modeField]: requested.mode };
    const set = Object.entries(values).filter(t => !Object.isNull(t[1]));
    return {
      ...Object.isNull(teammateId) ? {} : { [Resources.teammateIdField]: teammateId },
      [Resources.nameField]: this.name,
      [Resources.providerField]: this.provider,
      ...Object.fromEntries(set),
      ...requested.planFirst ? { [Resources.planFirstField]: true } : {},
      ...unavailableModel ? { [Resources.unavailableModelField]: true } : {},
      ...chosen.length === 0 ? {} : { [Resources.setInChatField]: chosen.filter(t => t === Resources.providerField || set.some(u => u[0] === t)) },
      ...Object.isNull(ran) ? {} : { [Resources.ranField]: ran.toJson() }
    };
  }

  public toString(): string {
    return Resources.formatReplySettings(this.name, this.provider, this.settings);
  }
}
