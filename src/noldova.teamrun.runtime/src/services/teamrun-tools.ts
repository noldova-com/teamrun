/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolRisk } from "@noldova/desktop.runtime";
import type { JsonObject } from "@noldova/context.json";
import { Resources as CoreResources } from "@noldova/teamrun.core";
import { PanelName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { TeamRunTool } from "../models/teamrun-tool.js";
import { Resources } from "../resources.js";

export class TeamRunTools {
  private static readonly READ_DEADLINE: number = 30_000;
  private static readonly CHECK_DEADLINE: number = 60_000;
  private static readonly MAXIMUM_DEADLINE: number = 120_000;
  private static readonly MESSAGE_LIMIT: number = 20;

  public static readonly all: readonly TeamRunTool[] = [
    new TeamRunTool(TeamRunTools.reading(Resources.listProjectsTool, Resources.listProjectsTitle, Resources.listProjectsDescription, {}),
      Resources.listProjectsCommand),
    new TeamRunTool(TeamRunTools.reading(Resources.listChatsTool, Resources.listChatsTitle, Resources.listChatsDescription,
      { [Resources.projectIdArgument]: TeamRunTools.text(Resources.projectIdDescription) }),
    Resources.listChatsCommand, new Map([[Resources.projectIdArgument, Resources.projectValue]])),
    new TeamRunTool(TeamRunTools.reading(Resources.listMessagesTool, Resources.listMessagesTitle, Resources.listMessagesDescription, {
      [Resources.chatIdArgument]: TeamRunTools.text(Resources.chatIdDescription),
      [Resources.beforeArgument]: TeamRunTools.integer(Resources.beforeDescription, 1),
      [Resources.limitArgument]: { ...TeamRunTools.integer(Resources.limitDescription, 1), default: TeamRunTools.MESSAGE_LIMIT }
    }, [Resources.chatIdArgument]), Resources.listMessagesCommand, new Map([
      [Resources.chatIdArgument, Resources.chatIdValue], [Resources.beforeArgument, Resources.beforeValue], [Resources.limitArgument, Resources.limitValue]
    ]), { [Resources.limitValue]: TeamRunTools.MESSAGE_LIMIT }),
    new TeamRunTool(TeamRunTools.reading(Resources.readContentTool, Resources.readContentTitle, Resources.readContentDescription, {
      [Resources.messageIdArgument]: TeamRunTools.text(Resources.messageIdDescription),
      [Resources.pathArgument]: TeamRunTools.text(Resources.contentPathDescription),
      [Resources.detailArgument]: TeamRunTools.integer(Resources.detailDescription, 0),
      [Resources.offsetArgument]: TeamRunTools.integer(Resources.contentOffsetDescription, 0),
      [Resources.lengthArgument]: { ...TeamRunTools.integer(Resources.lengthDescription, 1), maximum: ProtocolResources.contentRangeLength, default: Resources.readContentLength }
    }, [Resources.messageIdArgument, Resources.pathArgument, Resources.detailArgument]), Resources.readContentCommand, new Map([
      [Resources.messageIdArgument, Resources.messageIdValue], [Resources.pathArgument, Resources.pathValue], [Resources.detailArgument, Resources.detailValue],
      [Resources.offsetArgument, Resources.offsetValue], [Resources.lengthArgument, Resources.lengthValue]
    ]), { [Resources.lengthValue]: Resources.readContentLength }),
    new TeamRunTool(TeamRunTools.reading(Resources.readCutTool, Resources.readCutTitle, Resources.readCutDescription, {
      [Resources.messageIdArgument]: TeamRunTools.text(Resources.messageIdDescription),
      [Resources.pathArgument]: TeamRunTools.text(Resources.cutPathDescription),
      [Resources.detailArgument]: TeamRunTools.integer(Resources.detailDescription, 0),
      [Resources.offsetArgument]: TeamRunTools.integer(Resources.cutOffsetDescription, 0)
    }, [Resources.messageIdArgument, Resources.pathArgument, Resources.detailArgument]), Resources.readCutCommand, new Map([
      [Resources.messageIdArgument, Resources.messageIdValue], [Resources.pathArgument, Resources.pathValue], [Resources.detailArgument, Resources.detailValue],
      [Resources.offsetArgument, Resources.offsetValue]
    ])),
    new TeamRunTool(TeamRunTools.reading(Resources.listApprovalsTool, Resources.listApprovalsTitle, Resources.listApprovalsDescription, {
      [Resources.chatIdArgument]: TeamRunTools.text(Resources.chatIdDescription),
      [Resources.pendingArgument]: { type: "boolean", description: Resources.pendingDescription }
    }, [Resources.chatIdArgument]), Resources.listApprovalsCommand, new Map([
      [Resources.chatIdArgument, Resources.chatIdValue], [Resources.pendingArgument, Resources.pendingValue]
    ])),
    new TeamRunTool(TeamRunTools.reading(Resources.listProvidersTool, Resources.listProvidersTitle, Resources.listProvidersDescription, {}),
      Resources.listProvidersCommand),
    new TeamRunTool({
      ...TeamRunTools.reading(Resources.checkProviderTool, Resources.checkProviderTitle, Resources.checkProviderDescription,
        { [Resources.providerIdArgument]: TeamRunTools.text(Resources.providerIdDescription) }, [Resources.providerIdArgument]),
      hints: { isReadOnly: false, isDestructive: false, isOpenWorld: true },
      isResumable: true,
      deadline: { default: TeamRunTools.CHECK_DEADLINE, maximum: TeamRunTools.MAXIMUM_DEADLINE }
    }, Resources.checkProviderCommand, new Map([[Resources.providerIdArgument, Resources.providerIdValue]])),
    new TeamRunTool(TeamRunTools.reading(Resources.listTeammatesTool, Resources.listTeammatesTitle, Resources.listTeammatesDescription, {}),
      Resources.listTeammatesCommand, new Map(), {}, Resources.callerValue)
  ];

  public static readonly openPanel: IToolDescriptor = TeamRunTools.panel(Resources.openPanelTool, Resources.openPanelTitle, Resources.openPanelDescription);
  public static readonly closePanel: IToolDescriptor = TeamRunTools.panel(Resources.closePanelTool, Resources.closePanelTitle, Resources.closePanelDescription);

  public static readonly ownSettings: IToolDescriptor = TeamRunTools.reading(Resources.ownSettingsTool, Resources.ownSettingsTitle,
    Resources.ownSettingsDescription, {});

  public static readonly listReminders: IToolDescriptor = TeamRunTools.reading(Resources.listRemindersTool, Resources.listRemindersTitle,
    Resources.listRemindersDescription, {});

  public static readonly organizationPlace: IToolDescriptor = TeamRunTools.reading(Resources.organizationPlaceTool, Resources.organizationPlaceTitle,
    Resources.organizationPlaceDescription, {});

  public static readonly readOrganization: IToolDescriptor = TeamRunTools.reading(Resources.readOrganizationTool, Resources.readOrganizationTitle,
    Resources.readOrganizationDescription, { [Resources.organizationIdArgument]: { type: "string", minLength: 1, description: Resources.readOrganizationIdDescription } });

  public static readonly answerPerson: IToolDescriptor = TeamRunTools.reading(CoreResources.answerPersonTool, Resources.answerPersonTitle,
    Resources.answerPersonDescription, { [Resources.textArgument]: TeamRunTools.text(Resources.answerPersonTextDescription) }, [Resources.textArgument]);

  public static readonly takeWaitingMessages: IToolDescriptor = TeamRunTools.reading(CoreResources.takeWaitingTool, Resources.takeWaitingTitle,
    Resources.takeWaitingDescription, {});

  private static reading(name: string, title: string, description: string, properties: JsonObject, required: readonly string[] = []): IToolDescriptor {
    return {
      name,
      title,
      description,
      inputSchema: { type: "object", properties, required: [...required], additionalProperties: false },
      hints: { isReadOnly: true, isDestructive: false, isOpenWorld: false },
      risk: { default: ToolRisk.Low, maximum: ToolRisk.Low },
      deadline: { default: TeamRunTools.READ_DEADLINE, maximum: TeamRunTools.MAXIMUM_DEADLINE }
    };
  }

  private static panel(name: string, title: string, description: string): IToolDescriptor {
    return {
      ...TeamRunTools.reading(name, title, description, {
        [Resources.panelArgument]: { type: "string", enum: Object.values(PanelName), description: Resources.panelDescription },
        [Resources.chatIdArgument]: TeamRunTools.text(Resources.panelChatIdDescription)
      }, [Resources.panelArgument]),
      hints: { isReadOnly: false, isDestructive: false, isOpenWorld: false },
      isResumable: true
    };
  }

  private static text(description: string): JsonObject {
    return { type: "string", minLength: 1, description };
  }

  private static integer(description: string, minimum: number): JsonObject {
    return { type: "integer", minimum, description };
  }
}
