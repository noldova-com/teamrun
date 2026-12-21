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
  private readonly defaultModel: string;
  private readonly own: ChatMemberSettings;

  public constructor(chats: readonly TeammateChatSettings[], catalog: ModelCatalog, defaultModel: string, own: ChatMemberSettings) {
    this.chats = [...chats];
    this.catalog = catalog;
    this.defaultModel = defaultModel;
    this.own = own;
  }

  public modeNotes(mode: string | null): readonly string[] {
    const own = this.catalog.modeOf(mode);
    return ChatOwnChoices.notesOf(this.chats.map(t => {
      const chosen = Object.isNull(t.mode) ? undefined : this.catalog.modeOf(t.mode);
      return [t.title, Object.isUndefined(chosen) || chosen === own ? null : chosen.name];
    }));
  }

  public modelNotes(): readonly string[] {
    return this.settingsNotes(t => {
      if (this.runsOwnModel(t))
        return null;
      const name = Object.isNull(t.model) ? this.defaultModel : this.catalog.modelOf(t.model)?.displayName ?? ProviderModel.nameOf(t.model);
      return [name, ...Object.isNull(t.effort) ? [] : [this.effortText(t)], ...Object.isNull(t.speed) ? [] : [this.speedText(t)]].join(", ");
    });
  }

  public effortNotes(): readonly string[] {
    const levelOf = (t: ChatMemberSettings): string | null => t.effort ?? this.catalog.selectedEffortOf(t.model);
    return this.settingsNotes(t => this.runsOwnModel(t) && levelOf(t) !== levelOf(this.own) ? this.effortText(t) : null);
  }

  public speedNotes(): readonly string[] {
    const speedOf = (t: ChatMemberSettings): string | null => t.speed ?? this.catalog.defaultSpeedOf(t.model);
    return this.settingsNotes(t => this.runsOwnModel(t) && speedOf(t) !== speedOf(this.own) ? this.speedText(t) : null);
  }

  private settingsNotes(describe: (settings: ChatMemberSettings) => string | null): readonly string[] {
    return ChatOwnChoices.notesOf(this.chats.map(t => [t.title, Object.isNull(t.settings) ? null : describe(t.settings)]));
  }

  private runsOwnModel(settings: ChatMemberSettings): boolean {
    const listed = this.catalog.modelOf(settings.model);
    return settings.model === this.own.model || !Object.isUndefined(listed) && listed === this.catalog.modelOf(this.own.model);
  }

  private effortText(settings: ChatMemberSettings): string {
    return Resources.formatEffortChoice(this.catalog.effortName(settings.model, settings.effort));
  }

  private speedText(settings: ChatMemberSettings): string {
    const id = settings.speed ?? this.catalog.defaultSpeedOf(settings.model);
    return Resources.formatSpeedChoice(this.catalog.speedsOf(settings.model).find(t => t.id === id)?.name ?? Resources.formatEffort(id));
  }

  private static notesOf(choices: readonly (readonly [string, string | null])[]): readonly string[] {
    const notes = choices.flatMap(([title, choice]) => Object.isNull(choice) ? [] : [Resources.formatChatOwnChoice(title, choice)]);
    const rest = notes.length - Resources.shownChatOwnChoices;
    return rest <= 1 ? notes : [...notes.slice(0, Resources.shownChatOwnChoices), Resources.formatMoreChatOwnChoices(rest)];
  }
}
