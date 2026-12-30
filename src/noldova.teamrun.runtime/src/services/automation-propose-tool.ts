/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException, JsonReader } from "@noldova/context.json";
import {
  type IToolHandler,
  PermissionDetailKind,
  PermissionOption,
  type ToolCall,
  ToolContent,
  ToolFailure,
  ToolFailureCode,
  ToolFailureException,
  ToolResult,
  ToolRisk
} from "@noldova/desktop.runtime";
import {
  type AutomationMode,
  type IAutomationEngine,
  type IAutomationsService,
  type IChatsService,
  type ISenderTokens,
  type ITeammatesService
} from "@noldova/teamrun.core";
import { AutomationEventKind, AutomationRepeat, AutomationRule, AutomationSaveParams, AutomationTime, AutomationWatch } from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { PermissionTitle } from "../models/permission-title.js";
import { ToolArguments } from "../models/tool-arguments.js";
import { Resources } from "../resources.js";
import { MethodFailures } from "./method-failures.js";
import { ToolScope } from "./tool-scope.js";

export class AutomationProposeTool implements IToolHandler {
  private readonly moduleId: string;
  private readonly automations: Pick<IAutomationsService, "saveAsync">;
  private readonly engine: Pick<IAutomationEngine, "automationModeAsync" | "startedByItselfAsync">;
  private readonly senders: ISenderTokens;
  private readonly chats: IChatsService;
  private readonly teammates: ITeammatesService;

  public constructor(moduleId: string, automations: Pick<IAutomationsService, "saveAsync">,
    engine: Pick<IAutomationEngine, "automationModeAsync" | "startedByItselfAsync">, senders: ISenderTokens, chats: IChatsService, teammates: ITeammatesService) {
    this.moduleId = moduleId;
    this.automations = automations;
    this.engine = engine;
    this.senders = senders;
    this.chats = chats;
    this.teammates = teammates;
  }

  public async handleAsync(call: ToolCall): Promise<ToolResult> {
    const { chatId, teammateId } = ToolScope.of(call);
    const token = this.senders.senderTokenOf(call.session);
    const chat = await this.chats.findAsync(chatId);
    const teammate = Object.isNull(teammateId) ? null : await this.teammates.findAsync(teammateId);
    if (Object.isNull(token) || Object.isNull(chat) || Object.isNull(teammate))
      throw AutomationProposeTool.refused(Resources.automationNoRunningTurn);
    try {
      if (await this.engine.startedByItselfAsync(token))
        throw AutomationProposeTool.refused(Resources.automationRunRefused);
      const input = JsonReader.fromValue(call.arguments);
      const isInChat = input.hasField(Resources.inThisChatArgument) && input.readBoolean(Resources.inThisChatArgument);
      const place = isInChat ? chatId : null;
      const mode = await this.engine.automationModeAsync(teammate.id, place, null);
      const rule = new AutomationRule(ToolArguments.readNonBlank(input, Resources.nameArgument), teammate.id, isInChat ? null : chat.projectId, place,
        ToolArguments.readNonBlank(input, Resources.textArgument), mode.id, AutomationProposeTool.timeOf(input), AutomationProposeTool.watchOf(input));
      const outcome = await call.requestPermissionAsync({
        action: Resources.formatPermissionAction(this.moduleId, Resources.proposeAutomationTool),
        subject: `${chat.id}${Resources.nameSeparator}${teammate.id}`,
        title: PermissionTitle.clean(Resources.formatProposeAutomationRequest(rule.name, teammate.name)),
        details: [
          { label: Resources.startsLabel, value: Resources.formatAutomationStarts(rule), kind: PermissionDetailKind.Text },
          { label: Resources.automationTextLabel, value: rule.text, kind: PermissionDetailKind.AgentText },
          { label: Resources.automationModeLabel, value: Resources.formatAutomationMode(mode), kind: PermissionDetailKind.Text },
          { label: Resources.chatLabel, value: isInChat ? chat.title : Resources.automationOwnChat, kind: PermissionDetailKind.Text }
        ],
        risk: ToolRisk.High,
        options: [PermissionOption.AllowOnce, PermissionOption.Deny]
      });
      if (!outcome.isAllowed)
        throw new ToolFailureException(MethodFailures.ofDecision(outcome.decision));
      if (!AutomationProposeTool.isSame(mode, await this.engine.automationModeAsync(teammate.id, place, mode.id)))
        throw AutomationProposeTool.refused(Resources.automationModeMoved);
      call.markSending();
      await this.automations.saveAsync(new AutomationSaveParams(null, rule));
      return new ToolResult([ToolContent.fromText(Resources.formatAutomationAdded(rule.name), Resources.formatToolOrigin(Resources.proposeAutomationTool))]);
    }
    catch (error) {
      throw error instanceof ServiceException || error instanceof ArgumentException || error instanceof JsonException
        ? AutomationProposeTool.refused(error.message) : error;
    }
  }

  private static isSame(mode: AutomationMode, now: AutomationMode): boolean {
    return mode.kind === now.kind && mode.id === now.id && mode.level === now.level;
  }

  private static timeOf(input: JsonReader): AutomationTime | null {
    if (!input.hasField(Resources.repeatArgument))
      return null;
    const days = input.hasField(Resources.daysArgument) ? input.readStringArray(Resources.daysArgument).map(t => Resources.weekdayNames.indexOf(t)) : [];
    return new AutomationTime(input.readOneOf(Resources.repeatArgument, Object.values(AutomationRepeat)), AutomationProposeTool.optionalOf(input, Resources.timeArgument),
      AutomationProposeTool.optionalOf(input, Resources.dateArgument), days,
      input.hasField(Resources.hoursArgument) ? input.readInteger(Resources.hoursArgument) : null);
  }

  private static watchOf(input: JsonReader): AutomationWatch | null {
    return input.hasField(Resources.eventArgument) ? new AutomationWatch(input.readOneOf(Resources.eventArgument, Object.values(AutomationEventKind)),
      ToolArguments.readNonBlank(input, Resources.repositoryArgument),
      !input.hasField(Resources.onlyMineArgument) || input.readBoolean(Resources.onlyMineArgument)) : null;
  }

  private static optionalOf(input: JsonReader, name: string): string | null {
    return input.hasField(name) ? ToolArguments.readNonBlank(input, name) : null;
  }

  private static refused(message: string): ToolFailureException {
    return new ToolFailureException(new ToolFailure(ToolFailureCode.Refused, message));
  }
}
