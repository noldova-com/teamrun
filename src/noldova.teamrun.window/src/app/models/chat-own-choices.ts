/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type ChatMemberSettings, ProviderModel, type TeammateChatSettings } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ModelCatalog } from "./model-catalog";

export class ChatOwnChoices {
  private readonly chats: readonly TeammateChatSettings[];
  private readonly catalog: ModelCatalog;
  private readonly own: ChatMemberSettings;

  public constructor(chats: readonly TeammateChatSettings[], catalog: ModelCatalog, own: ChatMemberSettings) {
    this.chats = [...chats];
    this.catalog = catalog;
    this.own = own;
  }

  public modeNotes(mode: string | null): readonly string[] {
    const own = this.catalog.modeOf(mode);
    return this.notesOf(t => {
      const chosen = Object.isNull(t.mode) ? undefined : this.catalog.modeOf(t.mode);
      return Object.isUndefined(chosen) || chosen === own ? null : chosen.name;
    });
  }

  public modelNotes(): readonly string[] {
    return this.settingsNotes(t => {
      if (Object.isNull(t.model) || this.runsOwnModel(t))
        return null;
      const name = this.catalog.modelOf(t.model)?.displayName ?? ProviderModel.nameOf(t.model);
      return [name, ...Object.isNull(t.effort) ? [] : [this.effortText(t.model, t.effort)], ...Object.isNull(t.speed) ? [] : [this.speedText(t.model, t.speed)]].join(", ");
    });
  }

  public effortNotes(): readonly string[] {
    const own = this.own.effort ?? this.catalog.selectedEffortOf(this.own.model);
    return this.settingsNotes(t => Object.isNull(t.effort) || !this.runsOwnModel(t) || t.effort === own ? null : this.effortText(t.model, t.effort));
  }

  public speedNotes(): readonly string[] {
    const own = this.own.speed ?? this.catalog.defaultSpeedOf(this.own.model);
    return this.settingsNotes(t => Object.isNull(t.speed) || !this.runsOwnModel(t) || t.speed === own ? null : this.speedText(t.model, t.speed));
  }

  private settingsNotes(describe: (settings: ChatMemberSettings) => string | null): readonly string[] {
    return this.notesOf(t => Object.isNull(t.settings) ? null : describe(t.settings.filledFrom(this.own)));
  }

  private notesOf(describe: (chat: TeammateChatSettings) => string | null): readonly string[] {
    const notes = this.chats.flatMap(t => {
      const choice = describe(t);
      return Object.isNull(choice) ? [] : [Resources.formatChatOwnChoice(t.title, choice)];
    });
    const rest = notes.length - Resources.shownChatOwnChoices;
    return rest <= 1 ? notes : [...notes.slice(0, Resources.shownChatOwnChoices), Resources.formatMoreChatOwnChoices(rest)];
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
