/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, type Provider, ProviderModel, type TeammateChatSettings } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ModelCatalog } from "./model-catalog";

export class ChatOwnChoices {
  private readonly chats: readonly TeammateChatSettings[];
  private readonly catalog: ModelCatalog;
  private readonly own: ChatMemberSettings;
  private readonly providers: readonly Provider[];

  public constructor(chats: readonly TeammateChatSettings[], catalog: ModelCatalog, own: ChatMemberSettings, providers: readonly Provider[] = []) {
    this.chats = [...chats];
    this.catalog = catalog;
    this.own = own;
    this.providers = [...providers];
  }

  public modeNotes(mode: string | null): readonly string[] {
    const own = this.catalog.modeOf(mode);
    return this.notesOf(t => {
      const chosen = Object.isNull(t.mode) || this.isMoved(t.settings) ? undefined : this.catalog.modeOf(t.mode);
      return Object.isUndefined(chosen) || chosen === own ? null : chosen.name;
    });
  }

  public modelNotes(): readonly string[] {
    return this.notesOf(chat => {
      if (Object.isNull(chat.settings))
        return null;
      if (this.isMoved(chat.settings))
        return this.movedText(chat.settings);
      const t = chat.settings.filledFrom(this.own);
      if (Object.isNull(t.model) || this.runsOwnModel(t))
        return null;
      const name = this.catalog.modelOf(t.model)?.displayName ?? ProviderModel.nameOf(t.model);
      return [name, ...Object.isNull(t.effort) ? [] : [this.effortText(t.model, t.effort)], ...Object.isNull(t.speed) ? [] : [this.speedText(t.model, t.speed)]].join(", ");
    });
  }

  public effortNotes(): readonly string[] {
    const own = this.own.effort ?? this.catalog.selectedEffortOf(this.own.model);
    return this.settingsNotes(t => {
      const effort = t.usesDefaultEffort ? this.catalog.selectedEffortOf(t.model) : t.effort;
      if (!this.runsOwnModel(t) || effort === own || Object.isNull(t.effort) && !t.usesDefaultEffort)
        return null;
      return Object.isNull(t.effort) ? Resources.formatEffortChoice(Resources.modelDefaultEffort) : this.effortText(t.model, t.effort);
    });
  }

  public speedNotes(): readonly string[] {
    const own = this.own.speed ?? this.catalog.defaultSpeedOf(this.own.model);
    return this.settingsNotes(t => {
      const speed = t.usesDefaultSpeed ? this.catalog.defaultSpeedOf(t.model) : t.speed;
      if (!this.runsOwnModel(t) || speed === own || Object.isNull(t.speed) && !t.usesDefaultSpeed)
        return null;
      return Object.isNull(t.speed) ? Resources.formatSpeedChoice(Resources.modelDefaultSpeed) : this.speedText(t.model, t.speed);
    });
  }

  private settingsNotes(describe: (settings: ChatMemberSettings) => string | null): readonly string[] {
    return this.notesOf(t => Object.isNull(t.settings) || this.isMoved(t.settings) ? null : describe(t.settings.filledFrom(this.own)));
  }

  private notesOf(describe: (chat: TeammateChatSettings) => string | null): readonly string[] {
    const notes = this.chats.flatMap(t => {
      const choice = describe(t);
      return Object.isNull(choice) ? [] : [Resources.formatChatOwnChoice(t.title, choice)];
    });
    const rest = notes.length - Resources.shownChatOwnChoices;
    return rest <= 1 ? notes : [...notes.slice(0, Resources.shownChatOwnChoices), Resources.formatMoreChatOwnChoices(rest)];
  }

  private isMoved(settings: ChatMemberSettings | null): boolean {
    const providerId = settings?.providerId ?? null;
    return !Object.isNull(providerId) && providerId !== this.own.providerId;
  }

  private movedText(settings: ChatMemberSettings): string {
    return [...this.providers.filter(t => t.id === settings.providerId).map(t => t.label),
      ...Object.isNull(settings.model) ? [] : [ProviderModel.nameOf(settings.model)],
      ...Object.isNull(settings.effort) ? [] : [Resources.formatEffortChoice(Resources.formatEffort(settings.effort))],
      ...Object.isNull(settings.speed) ? [] : [Resources.formatSpeedChoice(Resources.formatEffort(settings.speed))]].join(", ");
  }

  private runsOwnModel(settings: ChatMemberSettings): boolean {
    const listed = this.catalog.modelOf(settings.model);
    return settings.model === this.own.model || !Object.isUndefined(listed) && listed === this.catalog.modelOf(this.own.model);
  }

  private effortText(model: string | null, effort: string): string {
    return Resources.formatEffortChoice(this.catalog.effortName(model, effort));
  }

  private speedText(model: string | null, speed: string): string {
    return Resources.formatSpeedChoice(this.catalog.speedsOf(model).find(t => t.id === speed)?.name ?? Resources.formatEffort(speed));
  }
}
