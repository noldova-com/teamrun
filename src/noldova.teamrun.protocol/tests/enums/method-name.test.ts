/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { MethodName } from "@noldova/teamrun.protocol";

@TestClass
export class MethodNameTests {
  @TestMethod
  public usesMemberNamesAsValues(): void {
    Assert.areEqual("ProviderKindList", MethodName.ProviderKindList);
    Assert.areEqual("ProviderListModels", MethodName.ProviderListModels);
    Assert.areEqual("ProviderList", MethodName.ProviderList);
    Assert.areEqual("ProviderCreate", MethodName.ProviderCreate);
    Assert.areEqual("ProviderUpdate", MethodName.ProviderUpdate);
    Assert.areEqual("ProviderSetEnabled", MethodName.ProviderSetEnabled);
    Assert.areEqual("ProviderCheck", MethodName.ProviderCheck);
    Assert.areEqual("ProviderSignIn", MethodName.ProviderSignIn);
    Assert.areEqual("ProviderSignInCancel", MethodName.ProviderSignInCancel);
    Assert.areEqual("ProviderSignInList", MethodName.ProviderSignInList);
    Assert.areEqual("ModelListWaitList", MethodName.ModelListWaitList);
    Assert.areEqual("ProviderSignInCommand", MethodName.ProviderSignInCommand);
    Assert.areEqual("AcpAgentList", MethodName.AcpAgentList);
    Assert.areEqual("AcpAgentIcon", MethodName.AcpAgentIcon);
    Assert.areEqual("AcpAgentAdd", MethodName.AcpAgentAdd);
    Assert.areEqual("AcpLocalCommandAdd", MethodName.AcpLocalCommandAdd);
    Assert.areEqual("AcpAgentRemove", MethodName.AcpAgentRemove);
    Assert.areEqual("ProviderSignOut", MethodName.ProviderSignOut);
    Assert.areEqual("ProviderOwnMcpServerList", MethodName.ProviderOwnMcpServerList);
    Assert.areEqual("ProviderProfileDiscover", MethodName.ProviderProfileDiscover);
    Assert.areEqual("ProviderKindInstallationList", MethodName.ProviderKindInstallationList);
    Assert.areEqual("ProviderKindInstallationCheck", MethodName.ProviderKindInstallationCheck);
    Assert.areEqual("ProviderToolList", MethodName.ProviderToolList);
    Assert.areEqual("ProviderKindInstall", MethodName.ProviderKindInstall);
    Assert.areEqual("ProviderKindInstallCancel", MethodName.ProviderKindInstallCancel);
    Assert.areEqual("ProviderRemovalPreview", MethodName.ProviderRemovalPreview);
    Assert.areEqual("ProviderDelete", MethodName.ProviderDelete);
    Assert.areEqual("ProjectList", MethodName.ProjectList);
    Assert.areEqual("ProjectOpen", MethodName.ProjectOpen);
    Assert.areEqual("ProjectForget", MethodName.ProjectForget);
    Assert.areEqual("ProjectCheckpointCount", MethodName.ProjectCheckpointCount);
    Assert.areEqual("ProjectsLayoutRead", MethodName.ProjectsLayoutRead);
    Assert.areEqual("ProjectsLayoutSave", MethodName.ProjectsLayoutSave);
    Assert.areEqual("ChatList", MethodName.ChatList);
    Assert.areEqual("ChatListPart", MethodName.ChatListPart);
    Assert.areEqual("ChatListEmpty", MethodName.ChatListEmpty);
    Assert.areEqual("ChatListArchived", MethodName.ChatListArchived);
    Assert.areEqual("ChatArchive", MethodName.ChatArchive);
    Assert.areEqual("ChatUnarchive", MethodName.ChatUnarchive);
    Assert.areEqual("ChatWorkRead", MethodName.ChatWorkRead);
    Assert.areEqual("ChatArchiveSeen", MethodName.ChatArchiveSeen);
    Assert.areEqual("ChatRead", MethodName.ChatRead);
    Assert.areEqual("ChatCreate", MethodName.ChatCreate);
    Assert.areEqual("ChatRename", MethodName.ChatRename);
    Assert.areEqual("ChatTouch", MethodName.ChatTouch);
    Assert.areEqual("ChatGoOn", MethodName.ChatGoOn);
    Assert.areEqual("UsedTeammateList", MethodName.UsedTeammateList);
    Assert.areEqual("ChatResponderSet", MethodName.ChatResponderSet);
    Assert.areEqual("ChatDelete", MethodName.ChatDelete);
    Assert.areEqual("ChatFolderCount", MethodName.ChatFolderCount);
    Assert.areEqual("ChatRewind", MethodName.ChatRewind);
    Assert.areEqual("ChatRewindScope", MethodName.ChatRewindScope);
    Assert.areEqual("ChatScratchList", MethodName.ChatScratchList);
    Assert.areEqual("ChatScratchRead", MethodName.ChatScratchRead);
    Assert.areEqual("ChatScratchMeasure", MethodName.ChatScratchMeasure);
    Assert.areEqual("ChatScratchClean", MethodName.ChatScratchClean);
    Assert.areEqual("ScratchRulesRead", MethodName.ScratchRulesRead);
    Assert.areEqual("ScratchRulesSave", MethodName.ScratchRulesSave);
    Assert.areEqual("ScratchRulesPlan", MethodName.ScratchRulesPlan);
    Assert.areEqual("ScratchRulesRun", MethodName.ScratchRulesRun);
    Assert.areEqual("UnusedFilesRead", MethodName.UnusedFilesRead);
    Assert.areEqual("UnusedFilesClean", MethodName.UnusedFilesClean);
    Assert.areEqual("UnusedCheckpointsList", MethodName.UnusedCheckpointsList);
    Assert.areEqual("UnusedCheckpointsDelete", MethodName.UnusedCheckpointsDelete);
    Assert.areEqual("UnusedCheckpointsFinish", MethodName.UnusedCheckpointsFinish);
    Assert.areEqual("ChatSearch", MethodName.ChatSearch);
    Assert.areEqual("ChatFind", MethodName.ChatFind);
    Assert.areEqual("ChatWrittenFolders", MethodName.ChatWrittenFolders);
    Assert.areEqual("CreatedPullRequestList", MethodName.CreatedPullRequestList);
    Assert.areEqual("PushedRepositoryList", MethodName.PushedRepositoryList);
    Assert.areEqual("PullRequestsMatch", MethodName.PullRequestsMatch);
    Assert.areEqual("TeammatePullRequestList", MethodName.TeammatePullRequestList);
    Assert.areEqual("PullRequestTextSave", MethodName.PullRequestTextSave);
    Assert.areEqual("TeammateIssueList", MethodName.TeammateIssueList);
    Assert.areEqual("IssuesSettle", MethodName.IssuesSettle);
    Assert.areEqual("TeammateIssueGive", MethodName.TeammateIssueGive);
    Assert.areEqual("PersonFlagList", MethodName.PersonFlagList);
    Assert.areEqual("PersonAnswer", MethodName.PersonAnswer);
    Assert.areEqual("WaitingMessagesTake", MethodName.WaitingMessagesTake);
    Assert.areEqual("PersonFlagAdd", MethodName.PersonFlagAdd);
    Assert.areEqual("PersonFlagRemove", MethodName.PersonFlagRemove);
    Assert.areEqual("PersonFlagDone", MethodName.PersonFlagDone);
    Assert.areEqual("NotPutBackList", MethodName.NotPutBackList);
    Assert.areEqual("NotPutBackDone", MethodName.NotPutBackDone);
    Assert.areEqual("ChatFolderAttach", MethodName.ChatFolderAttach);
    Assert.areEqual("ChatFolderDetach", MethodName.ChatFolderDetach);
    Assert.areEqual("ChatFolderAdd", MethodName.ChatFolderAdd);
    Assert.areEqual("ChatFolderRemove", MethodName.ChatFolderRemove);
    Assert.areEqual("ChatFolderCheck", MethodName.ChatFolderCheck);
    Assert.areEqual("AttachedFolderList", MethodName.AttachedFolderList);
    Assert.areEqual("MessageSearch", MethodName.MessageSearch);
    Assert.areEqual("MessageList", MethodName.MessageList);
    Assert.areEqual("MessageShapeList", MethodName.MessageShapeList);
    Assert.areEqual("MessageSend", MethodName.MessageSend);
    Assert.areEqual("MessageContentRead", MethodName.MessageContentRead);
    Assert.areEqual("ApprovalContentRead", MethodName.ApprovalContentRead);
    Assert.areEqual("MessageCutRead", MethodName.MessageCutRead);
    Assert.areEqual("MessageDetailsPage", MethodName.MessageDetailsPage);
    Assert.areEqual("MessageCancel", MethodName.MessageCancel);
    Assert.areEqual("MessageSteer", MethodName.MessageSteer);
    Assert.areEqual("MessageApprovePlan", MethodName.MessageApprovePlan);
    Assert.areEqual("MessageCommandMove", MethodName.MessageCommandMove);
    Assert.areEqual("ReportCommandMove", MethodName.ReportCommandMove);
    Assert.areEqual("ChatCancel", MethodName.ChatCancel);
    Assert.areEqual("RunningRepliesStop", MethodName.RunningRepliesStop);
    Assert.areEqual("ApprovalList", MethodName.ApprovalList);
    Assert.areEqual("ApprovalDecide", MethodName.ApprovalDecide);
    Assert.areEqual("BackgroundTaskList", MethodName.BackgroundTaskList);
    Assert.areEqual("BackgroundTaskRead", MethodName.BackgroundTaskRead);
    Assert.areEqual("BackgroundTaskStop", MethodName.BackgroundTaskStop);
    Assert.areEqual("BackgroundTaskClearFinished", MethodName.BackgroundTaskClearFinished);
    Assert.areEqual("PlanClearFinished", MethodName.PlanClearFinished);
    Assert.areEqual("SubAgentStart", MethodName.SubAgentStart);
    Assert.areEqual("SubAgentWait", MethodName.SubAgentWait);
    Assert.areEqual("SubAgentStop", MethodName.SubAgentStop);
    Assert.areEqual("PlanUsageList", MethodName.PlanUsageList);
    Assert.areEqual("PlanUsageRead", MethodName.PlanUsageRead);
    Assert.areEqual("UsageResetUse", MethodName.UsageResetUse);
    Assert.areEqual("TeammateUsageList", MethodName.TeammateUsageList);
    Assert.areEqual("TeammateLastReplyList", MethodName.TeammateLastReplyList);
    Assert.areEqual("WindowFocused", MethodName.WindowFocused);
    Assert.areEqual("WindowClosed", MethodName.WindowClosed);
    Assert.areEqual("WindowReload", MethodName.WindowReload);
    Assert.areEqual("PanelAnswered", MethodName.PanelAnswered);
    Assert.areEqual("SharedMcpServerList", MethodName.SharedMcpServerList);
    Assert.areEqual("SharedMcpServerCreate", MethodName.SharedMcpServerCreate);
    Assert.areEqual("SharedMcpServerUpdate", MethodName.SharedMcpServerUpdate);
    Assert.areEqual("SharedMcpServerDelete", MethodName.SharedMcpServerDelete);
    Assert.areEqual("SharedMcpProviderSet", MethodName.SharedMcpProviderSet);
    Assert.areEqual("SharedMcpTeammateSet", MethodName.SharedMcpTeammateSet);
    Assert.areEqual("SharedMcpSecretSet", MethodName.SharedMcpSecretSet);
    Assert.areEqual("SharedMcpSignInStart", MethodName.SharedMcpSignInStart);
    Assert.areEqual("SharedMcpSignOut", MethodName.SharedMcpSignOut);
    Assert.areEqual("ComputerUseGrantList", MethodName.ComputerUseGrantList);
    Assert.areEqual("ComputerUseGrantRevoke", MethodName.ComputerUseGrantRevoke);
    Assert.areEqual("WaitingMessageAdd", MethodName.WaitingMessageAdd);
    Assert.areEqual("ReminderList", MethodName.ReminderList);
    Assert.areEqual("ReminderCancel", MethodName.ReminderCancel);
    Assert.areEqual("OwnReminderList", MethodName.OwnReminderList);
    Assert.areEqual("OwnReminderCancel", MethodName.OwnReminderCancel);
    Assert.areEqual("WaitingMessageList", MethodName.WaitingMessageList);
    Assert.areEqual("WaitingMessageEdit", MethodName.WaitingMessageEdit);
    Assert.areEqual("WaitingMessageRemove", MethodName.WaitingMessageRemove);
    Assert.areEqual("WaitingMessageSendNow", MethodName.WaitingMessageSendNow);
    Assert.areEqual("OutsideConnectionRead", MethodName.OutsideConnectionRead);
    Assert.areEqual("OutsideTokenReset", MethodName.OutsideTokenReset);
    Assert.areEqual("AttachmentRead", MethodName.AttachmentRead);
    Assert.areEqual("AttachmentShare", MethodName.AttachmentShare);
    Assert.areEqual("AttachmentExists", MethodName.AttachmentExists);
    Assert.areEqual("WrittenImageRead", MethodName.WrittenImageRead);
    Assert.areEqual("WrittenImageShare", MethodName.WrittenImageShare);
    Assert.areEqual("LinkedFolderList", MethodName.LinkedFolderList);
    Assert.areEqual("LinkedFileRead", MethodName.LinkedFileRead);
    Assert.areEqual("DraftSave", MethodName.DraftSave);
    Assert.areEqual("DraftRead", MethodName.DraftRead);
    Assert.areEqual("DraftDiscard", MethodName.DraftDiscard);
    Assert.areEqual("ReadingPositionList", MethodName.ReadingPositionList);
    Assert.areEqual("ReadingPositionSave", MethodName.ReadingPositionSave);
    Assert.areEqual("RunOutputList", MethodName.RunOutputList);
    Assert.areEqual("RunOutputSave", MethodName.RunOutputSave);
    Assert.areEqual("DailyBackupRead", MethodName.DailyBackupRead);
    Assert.areEqual("DailyBackupLetGo", MethodName.DailyBackupLetGo);
    Assert.areEqual("RestorableBackupRead", MethodName.RestorableBackupRead);
    Assert.areEqual("DataFolderRead", MethodName.DataFolderRead);
    Assert.areEqual("FirstLaunchRead", MethodName.FirstLaunchRead);
    Assert.areEqual("FirstLaunchFinish", MethodName.FirstLaunchFinish);
    Assert.areEqual("ChatSetMemberMode", MethodName.ChatSetMemberMode);
    Assert.areEqual("ChatSetMemberSettings", MethodName.ChatSetMemberSettings);
    Assert.areEqual("ChatSetPlanFirst", MethodName.ChatSetPlanFirst);
    Assert.areEqual("OrganizationList", MethodName.OrganizationList);
    Assert.areEqual("OrganizationMove", MethodName.OrganizationMove);
    Assert.areEqual("DepartmentCreate", MethodName.DepartmentCreate);
    Assert.areEqual("DepartmentUpdate", MethodName.DepartmentUpdate);
    Assert.areEqual("DepartmentMove", MethodName.DepartmentMove);
    Assert.areEqual("DepartmentDelete", MethodName.DepartmentDelete);
    Assert.areEqual("DepartmentMemberSet", MethodName.DepartmentMemberSet);
    Assert.areEqual("NodeTypeCreate", MethodName.NodeTypeCreate);
    Assert.areEqual("NodeTypeUpdate", MethodName.NodeTypeUpdate);
    Assert.areEqual("NodeTypeDelete", MethodName.NodeTypeDelete);
    Assert.areEqual("OrganizationLayoutRead", MethodName.OrganizationLayoutRead);
    Assert.areEqual("OrganizationLayoutSave", MethodName.OrganizationLayoutSave);
    Assert.areEqual("TeammateWorkRead", MethodName.TeammateWorkRead);
    Assert.areEqual("TeammateChatSettingsList", MethodName.TeammateChatSettingsList);
    Assert.areEqual("ChatReplySettingsList", MethodName.ChatReplySettingsList);
    Assert.areEqual("RunningSettingsRead", MethodName.RunningSettingsRead);
  }

  @TestMethod
  public valuesAreDistinct(): void {
    const values = Object.values(MethodName);

    Assert.areEqual(values.length, new Set(values).size);
  }
}
