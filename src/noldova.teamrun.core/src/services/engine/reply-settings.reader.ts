/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  type ChatListParams,
  type ChatMember,
  ChatIdParams,
  ChatMemberSettings,
  ChatReplySettings,
  ErrorCode,
  ModelNames,
  type Provenance,
  type Provider,
  ProviderListModelsParams,
  ProviderModel,
  type RequestedSettings,
  Resources as ProtocolResources,
  RunningSettings,
  type RunningSettingsParams,
  type Teammate
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IKnownModels } from "../../interfaces/i-known-models.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import { NextSettings } from "../../models/next-settings.js";
import { Resources } from "../../resources.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import type { EngineServices } from "./engine-services.js";
import type { ReplySustain } from "./reply-sustain.js";
import type { TurnState } from "./turn-state.js";

export class ReplySettingsReader {
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly providers: IProvidersService;
  private readonly teammates: ITeammatesService;
  private readonly registry: ProviderKindRegistry;
  private readonly state: TurnState;
  private readonly replySustain: ReplySustain;
  private readonly teammateSettingsOfAsync: IEngineCallbacks["teammateSettingsOfAsync"];
  private readonly plansFirstAsync: IEngineCallbacks["plansFirstAsync"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, replySustain: ReplySustain) {
    this.chats = services.chats;
    this.messages = services.messages;
    this.providers = services.providers;
    this.teammates = services.teammates;
    this.registry = services.registry;
    this.state = state;
    this.replySustain = replySustain;
    this.teammateSettingsOfAsync = callbacks.teammateSettingsOfAsync;
    this.plansFirstAsync = callbacks.plansFirstAsync;
  }

  public async listAsync(params: ChatListParams, models: IKnownModels): Promise<readonly ChatReplySettings[]> {
    const listed: ChatReplySettings[] = [];
    const teammates = await this.teammates.listAsync();
    const providers = await this.providers.listAsync();
    for (const { id } of await this.chats.listAsync(params)) {
      for (const member of await this.chats.listMembersAsync(new ChatIdParams(id))) {
        const teammate = teammates.find(t => t.id === member.teammateId);
        const providerId = teammate?.inChat(member.settings).providerId;
        const provider = providers.find(t => t.id === providerId);
        if (!Object.isUndefined(teammate) && !Object.isUndefined(provider) && this.registry.has(provider.kind))
          listed.push(await this.memberOfAsync(member, teammate, provider, models));
      }
    }
    return listed;
  }

  public async nextAsync(member: ChatMember): Promise<NextSettings | null> {
    const teammate = await this.teammates.findAsync(member.teammateId);
    const provider = Object.isNull(teammate) ? null : await this.providers.findAsync(teammate.inChat(member.settings).providerId);
    if (Object.isNull(teammate) || Object.isNull(provider) || !this.registry.has(provider.kind))
      return null;
    const prepared = await this.preparedAsync(member, teammate, provider);
    return await this.replySustain.nextFallbackAsync(teammate, prepared.requested, member.chatId)
      ?? prepared;
  }

  public async readRunningAsync(params: RunningSettingsParams, models: IKnownModels): Promise<RunningSettings> {
    const turn = this.state.turns.get(params.senderToken);
    const run = Object.isUndefined(turn) ? undefined : this.state.replyRuns.get(turn);
    const provider = turn?.provider;
    if (Object.isUndefined(run) || Object.isNullOrUndefined(provider))
      throw new ServiceException(ErrorCode.Unauthorized, Resources.senderTurnEnded, []);
    const names = new ModelNames(await ReplySettingsReader.modelsOfAsync(run.requested.kind, provider.id, models));
    const running = run.running;
    const { requested, observed } = running;
    const model = ReplySettingsReader.modelOf(running);
    const speed = Object.isNull(observed.speedUnavailable) ? observed.speed ?? requested.speed : observed.speed;
    const mode = run.ceiling.runningName;
    return new RunningSettings(provider.label, names.modelName(model),
      names.effortName(model, observed.effort ?? requested.effort), Object.isNull(speed) ? null : names.speedName(model, speed),
      mode === Resources.handOffModeUnknown ? null : mode);
  }

  private static async modelsOfAsync(kind: string, providerId: string | null, models: IKnownModels): Promise<readonly ProviderModel[]> {
    const known = models.knownModelsOf(providerId);
    if (known.length > 0)
      return known;
    const read = await models.modelCatalogAsync(new ProviderListModelsParams(kind, providerId)).catch(() => null);
    return Object.isNull(read) ? [] : read.models;
  }

  private async memberOfAsync(member: ChatMember, teammate: Teammate, provider: Provider, models: IKnownModels): Promise<ChatReplySettings> {
    const prepared = await this.preparedAsync(member, teammate, provider);
    const fallback = await this.replySustain.nextFallbackAsync(teammate, prepared.requested, member.chatId);
    const next = fallback ?? prepared;
    return this.settingsOfAsync(member.chatId, teammate.id, next, ReplySettingsReader.chosenOf(member, next, Object.isNull(fallback)), models);
  }

  private async preparedAsync(member: ChatMember, teammate: Teammate, provider: Provider): Promise<NextSettings> {
    const requested = (await this.teammateSettingsOfAsync(teammate, provider.kind, member.chatId, AnswerLimit.none))
      .withPlanFirst(await this.plansFirstAsync(member.chatId, provider.kind, teammate.id));
    const { model, effort } = teammate.settingsWith(member.settings);
    return new NextSettings(provider.id, requested, teammate.sustain, requested.model === model && requested.effort === effort);
  }

  private static chosenOf(member: ChatMember, next: NextSettings, isOwn: boolean): readonly string[] {
    const settings = next.holdsChosen ? member.settings : null;
    const chosen: string[] = [];
    if (isOwn && !Object.isNullOrUndefined(member.settings?.providerId))
      chosen.push(ProtocolResources.providerField);
    if (!Object.isNullOrUndefined(settings?.model))
      chosen.push(ProtocolResources.modelField);
    if (!Object.isNullOrUndefined(settings?.effort) || settings?.usesDefaultEffort === true)
      chosen.push(ProtocolResources.effortField);
    if (!Object.isNullOrUndefined(settings?.speed) && settings.speed === next.requested.speed || settings?.usesDefaultSpeed === true)
      chosen.push(ProtocolResources.speedField);
    if (!Object.isNull(member.mode) && member.mode === next.requested.mode)
      chosen.push(ProtocolResources.modeField);
    return chosen;
  }

  private async settingsOfAsync(chatId: string, teammateId: string, next: NextSettings, chosen: readonly string[],
    models: IKnownModels): Promise<ChatReplySettings> {
    const known = models.knownModelsOf(next.providerId);
    const model = next.requested.model;
    const unavailable = !Object.isNull(model) && known.length > 0 && !ProviderModel.isFilePath(model) && Object.isUndefined(ProviderModel.findIn(known, model));
    const running = [...this.state.replyRuns].findLast(([t]) => !t.isEnded && t.message.chatId === chatId && t.message.teammateId === teammateId);
    const last = Object.isUndefined(running) ? await this.messages.findLastProvenanceAsync(chatId, teammateId) : running[1].running;
    return new ChatReplySettings(chatId, teammateId, next.providerId, next.requested, chosen, unavailable,
      Object.isNull(last) ? null : ReplySettingsReader.ranOf(last, next.requested, new ModelNames(known)));
  }

  private static modelOf({ requested, observed }: Provenance): string | null {
    return observed.model ?? (observed.unavailableModel ? null : requested.model);
  }

  private static ranOf(last: Provenance, next: RequestedSettings, names: ModelNames): ChatMemberSettings | null {
    const { requested, observed } = last;
    const model = ReplySettingsReader.modelOf(last);
    const effort = observed.effort ?? requested.effort;
    const isSame = requested.kind === next.kind && ReplySettingsReader.isSameModel(model, next, names)
      && ReplySettingsReader.isSameEffort(requested.effort, effort, next, names);
    return isSame || (Object.isNull(model) && Object.isNull(effort)) ? null : new ChatMemberSettings(model, effort);
  }

  private static isSameModel(model: string | null, next: RequestedSettings, names: ModelNames): boolean {
    if (Object.isNull(model))
      return true;
    const ran = names.modelOf(model);
    const planned = names.modelOf(next.model);
    return Object.isUndefined(ran) || Object.isUndefined(planned) ? model === next.model
      : (ran.resolvedModel ?? ran.id) === (planned.resolvedModel ?? planned.id);
  }

  private static isSameEffort(asked: string | null, effort: string | null, next: RequestedSettings, names: ModelNames): boolean {
    const planned = next.effort ?? names.selectedEffortOf(next.model);
    return Object.isNull(effort) || Object.isNull(planned) ? asked === next.effort : effort === planned;
  }
}
