/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { CliCommandResult } from "@noldova/desktop.cli";
import {
  Chat,
  ChatIdParams,
  ChatListParams,
  ChatMember,
  ChatReplySettings,
  Message,
  MethodName,
  Organization,
  PlanUsage,
  ProjectListing,
  Provider,
  ProviderKind,
  ProviderKindListParams,
  type ProviderModelList,
  Teammate,
  TeammateUsage
} from "@noldova/teamrun.protocol";

import { ListedReplySettings } from "../models/listed-reply-settings.js";
import { TeammateChat } from "../models/teammate-chat.js";
import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class TeammatesCommand extends TeamRunCommand {
  public readonly name: string = Resources.teammatesCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  private static chosenIn(settings: ChatReplySettings, providers: readonly Provider[]): JsonObject {
    return {
      ...settings.isChosen(Resources.providerField) ? { [Resources.providerField]: TeammatesCommand.providerIn(settings, providers) } : {},
      ...Object.fromEntries(Object.entries(settings.requested.toJson()).filter(t => settings.isChosen(t[0])))
    };
  }

  private static providerIn(settings: ChatReplySettings, providers: readonly Provider[]): string {
    return new ListedReplySettings(settings, [], providers).provider;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const caller = values.readOptionalText(Resources.callerValue);
    const teammates = await this.client.listAsync(MethodName.TeammateList, null, signal, t => Teammate.fromJson(t));
    const providers = await this.client.listAsync(MethodName.ProviderList, null, signal, t => Provider.fromJson(t));
    const catalogs = new Map<string, ProviderModelList | null>();
    await Promise.all(providers.filter(t => teammates.some(u => u.providerId === t.id))
      .map(async t => catalogs.set(t.id, await this.client.findModelsAsync(t, signal))));
    const chats: TeammateChat[] = [];
    const projects = await this.client.listAsync(MethodName.ProjectList, null, signal, t => ProjectListing.fromJson(t).project);
    const settings: ChatReplySettings[] = [];
    for (const projectId of [...projects.map(t => t.id), null]) {
      const params = new ChatListParams(projectId).toJson();
      settings.push(...await this.client.listAsync(MethodName.ChatReplySettingsList, params, signal, t => ChatReplySettings.fromJson(t)));
      for (const chat of await this.client.listAsync(MethodName.ChatList, params, signal, t => Chat.fromJson(t))) {
        const members = await this.client.listAsync(MethodName.ChatListMembers, new ChatIdParams(chat.id).toJson(), signal,
          t => ChatMember.fromJson(t));
        chats.push(new TeammateChat(chat, members.map(t => t.teammateId)));
      }
    }
    const open = await this.client.listAsync(MethodName.MessageListOpen, null, signal, t => Message.fromJson(t));
    const started = open.filter(t => !Object.isNull(t.startedAt));
    const usage = await this.client.listAsync(MethodName.TeammateUsageList, null, signal, t => TeammateUsage.fromJson(t));
    const plans = await this.client.listAsync(MethodName.PlanUsageList, null, signal, t => PlanUsage.fromJson(t));
    const kinds = await this.client.listAsync(MethodName.ProviderKindList, new ProviderKindListParams(false).toJson(), signal, t => ProviderKind.fromJson(t));
    const listed = await this.client.listAsync(MethodName.OrganizationList, null, signal, t => Organization.fromJson(t));
    const organizations = Object.isNull(caller) ? listed : listed.filter(t => t.placements.some(u => u.teammateId === caller));
    const rows: JsonObject[] = [];
    const lines: string[] = [];
    for (const teammate of teammates) {
      const provider = providers.find(t => t.id === teammate.providerId) ?? null;
      const joined = chats.filter(t => t.members.includes(teammate.id)).map(t => t.chat);
      const set = settings.filter(t => t.teammateId === teammate.id && t.chosen.length > 0);
      const answering = started.some(t => t.teammateId === teammate.id);
      const used = usage.filter(t => t.teammateId === teammate.id);
      const pool = kinds.find(t => t.id === provider?.kind)?.limitPoolOf(teammate.model) ?? null;
      const read = Object.isNull(provider) ? null : plans.find(t => t.providerId === provider.id && t.kind === provider.kind && t.pool === pool) ?? null;
      const own = Object.isNull(read) ? [] : [read];
      const placed = organizations.filter(t => t.placements.some(u => u.teammateId === teammate.id));
      const model = catalogs.get(teammate.providerId)?.models.find(t => Object.isNull(teammate.model) ? t.isDefault : t.id === teammate.model);
      const bounds = model?.contextWindows ?? null;
      rows.push({
        [Resources.idField]: teammate.id,
        [Resources.nameField]: teammate.name,
        [Resources.roleField]: Resources.publicRoleOf(teammate),
        [Resources.harnessField]: teammate.harness,
        [Resources.providerField]: Object.isNull(provider) ? null : TeammatesCommand.reported({
          [Resources.idField]: provider.id, [Resources.kindField]: provider.kind, [Resources.labelField]: provider.label,
          [Resources.emailField]: provider.identity?.email, [Resources.userNameField]: provider.identity?.userName,
          [Resources.planField]: String.isNullOrWhitespace(provider.identity?.plan ?? "") ? read?.plan : provider.identity?.plan,
          [Resources.organizationField]: provider.identity?.organization
        }),
        [Resources.modelField]: teammate.model,
        [Resources.effortField]: teammate.effort,
        [Resources.speedField]: teammate.speed,
        [Resources.modeField]: teammate.mode,
        [Resources.chosenContextWindowField]: teammate.contextWindow,
        [Resources.contextWindowsField]: bounds?.toJson() ?? null,
        [Resources.chatsField]: joined.map(t => ({ [Resources.idField]: t.id, [Resources.titleField]: t.title })),
        [Resources.chatSettingsField]: set.map(t => ({ [Resources.chatIdField]: t.chatId, ...TeammatesCommand.chosenIn(t, providers) })),
        [Resources.answeringField]: answering,
        [Resources.usageField]: used.map(t => TeammatesCommand.reported({
          [Resources.chatIdField]: t.chatId, [Resources.inputTokensField]: t.usage.inputTokens, [Resources.outputTokensField]: t.usage.outputTokens,
          [Resources.costUsdField]: t.usage.costUsd, [Resources.contextTokensField]: t.usage.context?.usedTokens,
          [Resources.contextWindowField]: t.usage.context?.windowTokens
        })),
        [Resources.planWindowsField]: own.flatMap(t => t.windows).map(t => TeammatesCommand.reported(t.toJson())),
        [Resources.planStopsField]: Resources.planStopsOf(own),
        [Resources.organizationsField]: placed.map(t => {
          const department = TeammatesCommand.departmentOf(t, teammate.id);
          const managerId = t.managerOf(teammate.id);
          return {
            [Resources.idField]: t.id, [Resources.nameField]: t.name, [Resources.departmentField]: department,
            [Resources.managerField]: Object.isNull(managerId) ? null
              : { [Resources.idField]: managerId, [Resources.nameField]: teammates.find(u => u.id === managerId)?.name ?? null }
          };
        })
      });
      lines.push(Resources.formatTeammate(teammate, provider, joined, answering));
      const window = Resources.formatContextWindow(teammate.contextWindow, bounds);
      if (!Object.isNull(window))
        lines.push(window);
      for (const chat of joined)
        lines.push(...set.filter(t => t.chatId === chat.id).map(t => Resources.formatChatSettings(chat.title, t, TeammatesCommand.providerIn(t, providers))));
      for (const reply of used) {
        const line = Resources.formatTeammateUsage(joined.find(t => t.id === reply.chatId)?.title ?? null, reply);
        if (!Object.isNull(line))
          lines.push(line);
      }
      if (own.some(t => t.usedUp || t.windows.length > 0))
        lines.push(Resources.formatPlans(own));
      for (const organization of placed) {
        const managerId = organization.managerOf(teammate.id);
        lines.push(Resources.formatTeammatePlace(organization.name, TeammatesCommand.departmentOf(organization, teammate.id),
          Object.isNull(managerId) ? null : teammates.find(t => t.id === managerId)?.name ?? managerId));
      }
    }
    return new CliCommandResult(rows, Resources.formatList(lines));
  }

  private static departmentOf(organization: Organization, teammateId: string): string | null {
    const departmentId = organization.departmentOf(teammateId);
    return organization.departments.find(t => t.id === departmentId)?.name ?? null;
  }
}
