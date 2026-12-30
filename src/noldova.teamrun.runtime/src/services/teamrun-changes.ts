/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolRisk } from "@noldova/desktop.runtime";
import type { JsonObject } from "@noldova/context.json";
import { AutomationEventKind, AutomationRepeat, Harness, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChangeGuard } from "../enums/change-guard.js";
import { TeamRunChange } from "../models/teamrun-change.js";
import { Resources } from "../resources.js";
import { StoppedReplies } from "./stopped-replies.js";

export class TeamRunChanges {
  private static readonly DEADLINE: number = 30_000;
  private static readonly MAXIMUM_DEADLINE: number = 120_000;
  private static readonly CHAT: ReadonlyMap<string, string> = new Map([[Resources.chatIdArgument, Resources.chatIdField]]);
  private static readonly MEMBER: ReadonlyMap<string, string> = new Map([
    [Resources.chatIdArgument, Resources.chatIdField], [Resources.teammateIdArgument, Resources.teammateIdField]
  ]);
  private static readonly TEAMMATE: ReadonlyMap<string, string> = new Map([
    [Resources.nameArgument, Resources.nameField], [Resources.roleArgument, Resources.roleField], [Resources.providerIdArgument, Resources.providerIdField],
    [Resources.modelArgument, Resources.modelField], [Resources.effortArgument, Resources.effortField],
    [Resources.contextWindowArgument, Resources.contextWindowField]
  ]);
  private static readonly ORGANIZATION: ReadonlyMap<string, string> = new Map([[Resources.organizationIdArgument, Resources.organizationIdField]]);
  private static readonly FOLDER: ReadonlyMap<string, string> = new Map([
    [Resources.chatIdArgument, Resources.chatIdField], [Resources.teammateIdArgument, Resources.reportIdField],
    [Resources.organizationIdArgument, Resources.organizationIdField], [Resources.folderArgument, Resources.folderField]
  ]);
  private static readonly UNIT: ReadonlyMap<string, string> = new Map([...TeamRunChanges.ORGANIZATION, [Resources.unitIdArgument, Resources.departmentIdField]]);
  private static readonly UNIT_TYPE: ReadonlyMap<string, string> = new Map([...TeamRunChanges.ORGANIZATION,
    [Resources.typeIdArgument, Resources.typeIdField]]);
  private static readonly MEMBER_PLACE: ReadonlyMap<string, string> = new Map([...TeamRunChanges.ORGANIZATION,
    [Resources.teammateIdArgument, Resources.teammateIdField]]);
  private static readonly UNDER: ReadonlyMap<string, string> = new Map([
    [Resources.underUnitIdArgument, Resources.underUnitIdField], [Resources.underTeammateIdArgument, Resources.underTeammateIdField],
    [Resources.orderArgument, Resources.orderField]
  ]);

  public static readonly all: readonly TeamRunChange[] = [
    new TeamRunChange(TeamRunChanges.changing(Resources.listProjectsTool, Resources.openProjectTool,
      Resources.openProjectTitle, Resources.openProjectDescription,
      { [Resources.folderArgument]: TeamRunChanges.text(Resources.folderDescription) }, [Resources.folderArgument], ToolRisk.Medium),
    MethodName.ProjectOpen, new Map([[Resources.folderArgument, Resources.rootPathField]]), true),
    new TeamRunChange(TeamRunChanges.changing(Resources.listProjectsTool, Resources.forgetProjectTool,
      Resources.forgetProjectTitle, Resources.forgetProjectDescription,
      { [Resources.projectIdArgument]: TeamRunChanges.text(Resources.changedProjectIdDescription) }, [Resources.projectIdArgument], ToolRisk.High),
    MethodName.ProjectForget, new Map([[Resources.projectIdArgument, Resources.projectIdField]]), true, ChangeGuard.OwnProject),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.createChatTool, Resources.createChatTitle, Resources.createChatDescription, {
      [Resources.projectIdArgument]: TeamRunChanges.text(Resources.newChatProjectIdDescription),
      [Resources.titleArgument]: TeamRunChanges.text(Resources.newChatTitleDescription),
      [Resources.organizationIdArgument]: TeamRunChanges.text(Resources.newChatOrganizationIdDescription),
      [Resources.unitIdArgument]: TeamRunChanges.text(Resources.newChatUnitIdDescription),
      [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.newChatTeammateIdDescription)
    }, []), MethodName.ChatCreate, new Map([
      [Resources.projectIdArgument, Resources.projectIdField], [Resources.titleArgument, Resources.titleField],
      [Resources.organizationIdArgument, Resources.organizationIdField], [Resources.unitIdArgument, Resources.departmentIdField],
      [Resources.teammateIdArgument, Resources.placeTeammateIdField]
    ]), false, ChangeGuard.Place, { [Resources.titleField]: null, [Resources.projectIdField]: null }),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.renameChatTool, Resources.renameChatTitle, Resources.renameChatDescription, {
      [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription),
      [Resources.titleArgument]: TeamRunChanges.text(Resources.chatTitleDescription)
    }, [Resources.chatIdArgument, Resources.titleArgument]), MethodName.ChatRename, new Map([
      [Resources.chatIdArgument, Resources.chatIdField], [Resources.titleArgument, Resources.titleField]
    ])),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.moveChatTool, Resources.moveChatTitle, Resources.moveChatDescription, {
      [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription),
      [Resources.projectIdArgument]: TeamRunChanges.text(Resources.targetProjectIdDescription)
    }, [Resources.chatIdArgument, Resources.projectIdArgument], ToolRisk.Medium), MethodName.ChatMove, new Map([
      [Resources.chatIdArgument, Resources.chatIdField], [Resources.projectIdArgument, Resources.projectIdField]
    ]), true, ChangeGuard.ChatFiles),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.archiveChatTool, Resources.archiveChatTitle,
      Resources.archiveChatDescription, {
      [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription),
      [Resources.anywayArgument]: { type: "boolean", description: Resources.anywayDescription }
    }, [Resources.chatIdArgument], ToolRisk.Medium), MethodName.ChatArchive, new Map([
      [Resources.chatIdArgument, Resources.chatIdField], [Resources.anywayArgument, Resources.anywayField]
    ]), true, ChangeGuard.OpenWork),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.unarchiveChatTool, Resources.unarchiveChatTitle,
      Resources.unarchiveChatDescription, { [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription) }, [Resources.chatIdArgument]),
    MethodName.ChatUnarchive, TeamRunChanges.CHAT),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.deleteChatTool, Resources.deleteChatTitle, Resources.deleteChatDescription,
      { [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription) }, [Resources.chatIdArgument], ToolRisk.High),
    MethodName.ChatDelete, TeamRunChanges.CHAT, true, ChangeGuard.OwnChat),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.addTeammateToChatTool,
      Resources.addTeammateToChatTitle, Resources.addTeammateToChatDescription,
      TeamRunChanges.member(), [Resources.chatIdArgument, Resources.teammateIdArgument]), MethodName.ChatAddMember, TeamRunChanges.MEMBER),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.removeTeammateFromChatTool, Resources.removeTeammateFromChatTitle,
      Resources.removeTeammateFromChatDescription, TeamRunChanges.member(), [Resources.chatIdArgument, Resources.teammateIdArgument], ToolRisk.Medium),
    MethodName.ChatRemoveMember, TeamRunChanges.MEMBER, true, ChangeGuard.OwnMembership),
    TeamRunChanges.folder(Resources.attachChatFolderTool, Resources.attachChatFolderTitle, Resources.attachChatFolderDescription, MethodName.ChatFolderAttach),
    TeamRunChanges.folder(Resources.addChatFolderTool, Resources.addChatFolderTitle, Resources.addChatFolderDescription, MethodName.ChatFolderAdd),
    TeamRunChanges.folder(Resources.removeChatFolderTool, Resources.removeChatFolderTitle, Resources.removeChatFolderDescription, MethodName.ChatFolderRemove),
    new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, Resources.cancelRepliesTool,
      Resources.cancelRepliesTitle, Resources.cancelRepliesDescription,
      { [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription) }, [Resources.chatIdArgument], ToolRisk.Medium),
    MethodName.ChatCancel, TeamRunChanges.CHAT, true, ChangeGuard.None, {}, false, t => StoppedReplies.answerOf(t)),
    new TeamRunChange(TeamRunChanges.changing(Resources.listTeammatesTool, Resources.createTeammateTool,
      Resources.createTeammateTitle, Resources.createTeammateDescription,
      TeamRunChanges.teammate({}), [Resources.nameArgument, Resources.providerIdArgument], ToolRisk.Medium),
    MethodName.TeammateCreate, TeamRunChanges.TEAMMATE, true, ChangeGuard.None, {
      [Resources.roleField]: null, [Resources.harnessField]: Harness.Provider, [Resources.modelField]: null, [Resources.effortField]: null
    }),
    new TeamRunChange(TeamRunChanges.changing(Resources.listTeammatesTool, Resources.updateTeammateTool,
      Resources.updateTeammateTitle, Resources.updateTeammateDescription,
      TeamRunChanges.teammate({ [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.teammateIdDescription) }), [Resources.teammateIdArgument],
      ToolRisk.Medium, ToolRisk.High),
    MethodName.TeammateUpdate, new Map([...TeamRunChanges.TEAMMATE, [Resources.teammateIdArgument, Resources.teammateIdField]]), true),
    new TeamRunChange(TeamRunChanges.changing(Resources.listTeammatesTool, Resources.moveTeammatesTool,
      Resources.moveTeammatesTitle, Resources.moveTeammatesDescription, {
        [Resources.teammateIdsArgument]: {
          type: "array", minItems: 1, items: TeamRunChanges.text(Resources.moveTeammatesTeammateIdDescription),
          description: Resources.moveTeammatesTeammateIdsDescription
        },
        [Resources.chatIdArgument]: TeamRunChanges.text(Resources.moveTeammatesChatIdDescription),
        [Resources.providerIdArgument]: TeamRunChanges.text(Resources.moveTeammatesProviderIdDescription),
        [Resources.modelArgument]: TeamRunChanges.text(Resources.moveTeammatesModelDescription)
      }, [Resources.providerIdArgument], ToolRisk.High),
    MethodName.TeammateMoveTo, new Map([
      [Resources.teammateIdsArgument, Resources.teammateIdsField], [Resources.chatIdArgument, Resources.chatIdField],
      [Resources.providerIdArgument, Resources.providerIdField], [Resources.modelArgument, Resources.modelField]
    ]), true),
    new TeamRunChange(TeamRunChanges.changing(Resources.listTeammatesTool, Resources.deleteTeammateTool,
      Resources.deleteTeammateTitle, Resources.deleteTeammateDescription,
      { [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.teammateIdDescription) }, [Resources.teammateIdArgument], ToolRisk.High),
    MethodName.TeammateDelete, new Map([[Resources.teammateIdArgument, Resources.teammateIdField]]), true, ChangeGuard.Caller),
    new TeamRunChange(TeamRunChanges.changing(Resources.listTeammatesTool, Resources.giveIssueTool, Resources.giveIssueTitle, Resources.giveIssueDescription, {
      [Resources.issueArgument]: TeamRunChanges.text(Resources.issueDescription),
      [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.issueTeammateIdDescription)
    }, [Resources.issueArgument]), MethodName.TeammateIssueGive, new Map([
      [Resources.issueArgument, Resources.issueField], [Resources.teammateIdArgument, Resources.teammateIdField]
    ]), false, ChangeGuard.None, { [Resources.teammateIdField]: null }),
    new TeamRunChange(TeamRunChanges.organizing(Resources.createOrganizationTool, Resources.createOrganizationTitle, Resources.createOrganizationDescription,
      { [Resources.nameArgument]: TeamRunChanges.text(Resources.organizationNameDescription) }, [Resources.nameArgument]),
    MethodName.OrganizationCreate, new Map([[Resources.nameArgument, Resources.nameField]]), true, ChangeGuard.None, { [Resources.folderField]: null }),
    new TeamRunChange(TeamRunChanges.organizing(Resources.renameOrganizationTool, Resources.renameOrganizationTitle, Resources.renameOrganizationDescription, {
      ...TeamRunChanges.organization(), [Resources.nameArgument]: TeamRunChanges.text(Resources.organizationNameDescription)
    }, [Resources.organizationIdArgument, Resources.nameArgument]),
    MethodName.OrganizationUpdate, new Map([...TeamRunChanges.ORGANIZATION, [Resources.nameArgument, Resources.nameField]]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.moveOrganizationTool, Resources.moveOrganizationTitle, Resources.moveOrganizationDescription, {
      ...TeamRunChanges.organization(), [Resources.orderArgument]: TeamRunChanges.order()
    }, [Resources.organizationIdArgument, Resources.orderArgument]),
    MethodName.OrganizationMove, new Map([...TeamRunChanges.ORGANIZATION, [Resources.orderArgument, Resources.orderField]]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.deleteOrganizationTool, Resources.deleteOrganizationTitle, Resources.deleteOrganizationDescription,
      TeamRunChanges.organization(), [Resources.organizationIdArgument], ToolRisk.High),
    MethodName.OrganizationDelete, TeamRunChanges.ORGANIZATION, true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.createUnitTypeTool, Resources.createUnitTypeTitle, Resources.createUnitTypeDescription, {
      ...TeamRunChanges.organization(), [Resources.nameArgument]: TeamRunChanges.text(Resources.unitTypeNameDescription)
    }, [Resources.organizationIdArgument, Resources.nameArgument]),
    MethodName.NodeTypeCreate, new Map([...TeamRunChanges.ORGANIZATION, [Resources.nameArgument, Resources.nameField]]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.renameUnitTypeTool, Resources.renameUnitTypeTitle, Resources.renameUnitTypeDescription, {
      ...TeamRunChanges.unitType(), [Resources.nameArgument]: TeamRunChanges.text(Resources.unitTypeNameDescription)
    }, [Resources.organizationIdArgument, Resources.typeIdArgument, Resources.nameArgument]),
    MethodName.NodeTypeUpdate, new Map([...TeamRunChanges.UNIT_TYPE, [Resources.nameArgument, Resources.nameField]]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.deleteUnitTypeTool, Resources.deleteUnitTypeTitle, Resources.deleteUnitTypeDescription,
      TeamRunChanges.unitType(), [Resources.organizationIdArgument, Resources.typeIdArgument], ToolRisk.High),
    MethodName.NodeTypeDelete, TeamRunChanges.UNIT_TYPE, true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.createUnitTool, Resources.createUnitTitle, Resources.createUnitDescription, {
      ...TeamRunChanges.organization(), [Resources.nameArgument]: TeamRunChanges.text(Resources.unitNameDescription),
      [Resources.typeIdArgument]: TeamRunChanges.text(Resources.unitTypeDescription), [Resources.leadIdArgument]: TeamRunChanges.nullable(Resources.leadIdDescription),
      ...TeamRunChanges.under(false)
    }, [Resources.organizationIdArgument, Resources.nameArgument]), MethodName.DepartmentCreate, new Map([
      ...TeamRunChanges.ORGANIZATION, [Resources.nameArgument, Resources.nameField], [Resources.typeIdArgument, Resources.typeIdField],
      [Resources.leadIdArgument, Resources.leaderIdField], ...TeamRunChanges.UNDER
    ]), true, ChangeGuard.Organization, { [Resources.leaderIdField]: null }),
    new TeamRunChange(TeamRunChanges.organizing(Resources.updateUnitTool, Resources.updateUnitTitle, Resources.updateUnitDescription, {
      ...TeamRunChanges.unit(), [Resources.nameArgument]: TeamRunChanges.text(Resources.unitNameDescription),
      [Resources.typeIdArgument]: TeamRunChanges.text(Resources.unitTypeDescription), [Resources.leadIdArgument]: TeamRunChanges.nullable(Resources.leadIdDescription),
      [Resources.colorArgument]: TeamRunChanges.nullable(Resources.unitColorDescription)
    }, [Resources.organizationIdArgument, Resources.unitIdArgument]), MethodName.DepartmentUpdate, new Map([
      ...TeamRunChanges.UNIT, [Resources.nameArgument, Resources.nameField], [Resources.typeIdArgument, Resources.typeIdField],
      [Resources.leadIdArgument, Resources.leaderIdField], [Resources.colorArgument, Resources.colorField]
    ]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.moveUnitTool, Resources.moveUnitTitle, Resources.moveUnitDescription, {
      ...TeamRunChanges.unit(), ...TeamRunChanges.under(true)
    }, [Resources.organizationIdArgument, Resources.unitIdArgument]), MethodName.DepartmentMove, new Map([...TeamRunChanges.UNIT, ...TeamRunChanges.UNDER]),
    true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.deleteUnitTool, Resources.deleteUnitTitle, Resources.deleteUnitDescription,
      TeamRunChanges.unit(), [Resources.organizationIdArgument, Resources.unitIdArgument], ToolRisk.High),
    MethodName.DepartmentDelete, TeamRunChanges.UNIT, true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.placeTeammateTool, Resources.placeTeammateTitle, Resources.placeTeammateDescription, {
      ...TeamRunChanges.organization(), [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.placedTeammateIdDescription), ...TeamRunChanges.under(true)
    }, [Resources.organizationIdArgument, Resources.teammateIdArgument]), MethodName.TeammatePlace,
    new Map([...TeamRunChanges.MEMBER_PLACE, ...TeamRunChanges.UNDER]), true, ChangeGuard.Organization),
    new TeamRunChange(TeamRunChanges.organizing(Resources.removeTeammateFromOrganizationTool, Resources.removeTeammateFromOrganizationTitle,
      Resources.removeTeammateFromOrganizationDescription, {
        ...TeamRunChanges.organization(), [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.teammateIdDescription)
      }, [Resources.organizationIdArgument, Resources.teammateIdArgument]), MethodName.TeammatePlace, TeamRunChanges.MEMBER_PLACE, true,
    ChangeGuard.Organization, { [Resources.parentField]: null, [Resources.orderField]: 0 })
  ];

  public static readonly send: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.sendMessageTool,
      Resources.sendMessageTitle, Resources.sendMessageDescription, {
    [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription),
    [Resources.textArgument]: TeamRunChanges.text(Resources.messageTextDescription),
    [Resources.wakeWhenDoneArgument]: { type: "boolean", description: Resources.wakeWhenDoneDescription },
    [Resources.urgentArgument]: { type: "boolean", description: Resources.urgentDescription }
  }, [Resources.chatIdArgument, Resources.textArgument], ToolRisk.Medium);

  public static readonly messageReport: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.messageReportTool,
      Resources.messageReportTitle, Resources.messageReportDescription, {
    [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.reportIdDescription),
    [Resources.textArgument]: TeamRunChanges.text(Resources.messageTextDescription),
    [Resources.organizationIdArgument]: TeamRunChanges.text(Resources.reportOrganizationIdDescription),
    [Resources.urgentArgument]: { type: "boolean", description: Resources.urgentDescription }
  }, [Resources.teammateIdArgument, Resources.textArgument], ToolRisk.Medium);

  public static readonly resetSession: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.resetSessionTool,
      Resources.resetSessionTitle, Resources.resetSessionDescription, {
    [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.resetTeammateIdDescription)
  }, [], ToolRisk.Medium);

  public static readonly moveCommand: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.moveCommandTool,
      Resources.moveCommandTitle, Resources.moveCommandDescription, {
    [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.reportIdDescription),
    [Resources.chatIdArgument]: TeamRunChanges.text(Resources.moveCommandChatIdDescription)
  }, [Resources.teammateIdArgument, Resources.chatIdArgument]);

  public static readonly flag: IToolDescriptor = TeamRunChanges.changing(Resources.removeFlagTool, Resources.flagTool, Resources.flagTitle,
    Resources.flagDescription, { [Resources.lineArgument]: { type: "string", minLength: 1, maxLength: ProtocolResources.maximumPersonFlagLength,
      description: Resources.flagLineDescription }, [Resources.suggestedAnswerArgument]: { type: "string", minLength: 1,
      maxLength: ProtocolResources.maximumPersonFlagLength, description: Resources.suggestedAnswerDescription } }, [Resources.lineArgument]);

  public static readonly removeFlag: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.removeFlagTool, Resources.removeFlagTitle,
    Resources.removeFlagDescription, { [Resources.flagIdArgument]: TeamRunChanges.text(Resources.flagIdDescription) }, [Resources.flagIdArgument]);

  public static readonly cancelReminder: IToolDescriptor = TeamRunChanges.changing(Resources.listRemindersTool, Resources.cancelReminderTool,
    Resources.cancelReminderTitle, Resources.cancelReminderDescription,
    { [Resources.reminderIdArgument]: TeamRunChanges.text(Resources.reminderIdDescription) }, [Resources.reminderIdArgument]);

  public static readonly setChatSettings: IToolDescriptor = TeamRunChanges.changing(Resources.listMessagesTool, Resources.setChatSettingsTool,
      Resources.setChatSettingsTitle, Resources.setChatSettingsDescription, {
    [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.settingsTeammateIdDescription),
    [Resources.modelArgument]: TeamRunChanges.text(Resources.chatModelDescription),
    [Resources.effortArgument]: TeamRunChanges.text(Resources.chatEffortDescription),
    [Resources.speedArgument]: TeamRunChanges.text(Resources.chatSpeedDescription),
    [Resources.clearArgument]: { type: "boolean", description: Resources.clearSettingsDescription }
  }, [], ToolRisk.Medium);

  public static readonly proposeAutomation: IToolDescriptor = TeamRunChanges.changing(Resources.listChatsTool, Resources.proposeAutomationTool,
      Resources.proposeAutomationTitle, Resources.proposeAutomationDescription, {
    [Resources.nameArgument]: TeamRunChanges.text(Resources.automationNameDescription),
    [Resources.textArgument]: TeamRunChanges.text(Resources.automationTextDescription),
    [Resources.repeatArgument]: { type: "string", enum: Object.values(AutomationRepeat), description: Resources.automationRepeatDescription },
    [Resources.timeArgument]: TeamRunChanges.text(Resources.automationTimeDescription),
    [Resources.dateArgument]: TeamRunChanges.text(Resources.automationDateDescription),
    [Resources.daysArgument]: { type: "array", items: { type: "string", enum: [...Resources.weekdayNames] }, description: Resources.automationDaysDescription },
    [Resources.hoursArgument]: { type: "integer", minimum: 1, description: Resources.automationHoursDescription },
    [Resources.eventArgument]: { type: "string", enum: Object.values(AutomationEventKind), description: Resources.automationEventDescription },
    [Resources.repositoryArgument]: TeamRunChanges.text(Resources.automationRepositoryDescription),
    [Resources.onlyMineArgument]: { type: "boolean", description: Resources.automationOnlyMineDescription },
    [Resources.inThisChatArgument]: { type: "boolean", description: Resources.automationInThisChatDescription }
  }, [Resources.nameArgument, Resources.textArgument], ToolRisk.High);

  private static changing(nextTool: string, name: string, title: string, description: string, properties: JsonObject, required: readonly string[],
    risk: ToolRisk = ToolRisk.Low, maximum: ToolRisk = risk): IToolDescriptor {
    return {
      name,
      title,
      description,
      inputSchema: { type: "object", properties, required: [...required], additionalProperties: false },
      hints: { isReadOnly: false, isDestructive: risk !== ToolRisk.Low, isOpenWorld: false },
      risk: { default: risk, maximum },
      marksSending: true,
      deadline: { default: TeamRunChanges.DEADLINE, maximum: TeamRunChanges.MAXIMUM_DEADLINE },
      nextTool
    };
  }

  private static folder(name: string, title: string, description: string, method: MethodName): TeamRunChange {
    return new TeamRunChange(TeamRunChanges.changing(Resources.listChatsTool, name, title, description, {
      [Resources.chatIdArgument]: TeamRunChanges.text(Resources.folderChatIdDescription),
      [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.folderReportIdDescription),
      [Resources.organizationIdArgument]: TeamRunChanges.text(Resources.reportOrganizationIdDescription),
      [Resources.folderArgument]: TeamRunChanges.text(Resources.chatFolderDescription)
    }, [Resources.folderArgument], ToolRisk.Medium), method, TeamRunChanges.FOLDER, true, ChangeGuard.ChatFolder);
  }

  private static organizing(name: string, title: string, description: string, properties: JsonObject, required: readonly string[],
    risk: ToolRisk = ToolRisk.Medium): IToolDescriptor {
    return TeamRunChanges.changing(Resources.readOrganizationTool, name, title, description, properties, required, risk);
  }

  private static organization(): JsonObject {
    return { [Resources.organizationIdArgument]: TeamRunChanges.text(Resources.organizationIdDescription) };
  }

  private static unit(): JsonObject {
    return { ...TeamRunChanges.organization(), [Resources.unitIdArgument]: TeamRunChanges.text(Resources.unitIdDescription) };
  }

  private static unitType(): JsonObject {
    return { ...TeamRunChanges.organization(), [Resources.typeIdArgument]: TeamRunChanges.text(Resources.typeIdDescription) };
  }

  private static under(ordered: boolean): JsonObject {
    return {
      [Resources.underUnitIdArgument]: TeamRunChanges.nullable(Resources.underUnitIdDescription),
      [Resources.underTeammateIdArgument]: TeamRunChanges.text(Resources.underTeammateIdDescription),
      ...ordered ? { [Resources.orderArgument]: TeamRunChanges.order() } : {}
    };
  }

  private static order(): JsonObject {
    return { type: "integer", minimum: 0, description: Resources.orderDescription };
  }

  private static nullable(description: string): JsonObject {
    return { type: ["string", "null"], minLength: 1, description };
  }

  private static member(): JsonObject {
    return {
      [Resources.chatIdArgument]: TeamRunChanges.text(Resources.chatIdDescription),
      [Resources.teammateIdArgument]: TeamRunChanges.text(Resources.teammateIdDescription)
    };
  }

  private static teammate(properties: JsonObject): JsonObject {
    return {
      ...properties,
      [Resources.nameArgument]: TeamRunChanges.text(Resources.teammateNameDescription),
      [Resources.roleArgument]: TeamRunChanges.text(Resources.roleDescription),
      [Resources.providerIdArgument]: TeamRunChanges.text(Resources.teammateProviderDescription),
      [Resources.modelArgument]: TeamRunChanges.text(Resources.modelDescription),
      [Resources.effortArgument]: TeamRunChanges.text(Resources.effortDescription),
      [Resources.contextWindowArgument]: { type: ["integer", "null"], minimum: 1, description: Resources.contextWindowDescription }
    };
  }

  private static text(description: string): JsonObject {
    return { type: "string", minLength: 1, description };
  }
}
