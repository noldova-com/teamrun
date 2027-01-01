/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { EventName } from "@noldova/teamrun.protocol";

@TestClass
export class EventNameTests {
  @TestMethod
  public usesMemberNamesAsValues(): void {
    Assert.areEqual("MessageCreated", EventName.MessageCreated);
    Assert.areEqual("MessageUpdated", EventName.MessageUpdated);
    Assert.areEqual("DetailAppended", EventName.DetailAppended);
    Assert.areEqual("DetailUpdated", EventName.DetailUpdated);
    Assert.areEqual("ReplyThinking", EventName.ReplyThinking);
    Assert.areEqual("ReplyCheckpointStarted", EventName.ReplyCheckpointStarted);
    Assert.areEqual("ReplyCheckpointEnded", EventName.ReplyCheckpointEnded);
    Assert.areEqual("ReplyCompactionStarted", EventName.ReplyCompactionStarted);
    Assert.areEqual("ReplyCompactionEnded", EventName.ReplyCompactionEnded);
    Assert.areEqual("ReplyRetrying", EventName.ReplyRetrying);
    Assert.areEqual("ReplyRetryEnded", EventName.ReplyRetryEnded);
    Assert.areEqual("ApprovalCreated", EventName.ApprovalCreated);
    Assert.areEqual("ApprovalUpdated", EventName.ApprovalUpdated);
    Assert.areEqual("ProviderUpdated", EventName.ProviderUpdated);
    Assert.areEqual("ProviderSignInsChanged", EventName.ProviderSignInsChanged);
    Assert.areEqual("ModelListWaitsChanged", EventName.ModelListWaitsChanged);
    Assert.areEqual("ProviderKindInstallationChanged", EventName.ProviderKindInstallationChanged);
    Assert.areEqual("SignInLink", EventName.SignInLink);
    Assert.areEqual("ChatRewound", EventName.ChatRewound);
    Assert.areEqual("ChatDeleted", EventName.ChatDeleted);
    Assert.areEqual("PullRequestCreated", EventName.PullRequestCreated);
    Assert.areEqual("PullRequestReleased", EventName.PullRequestReleased);
    Assert.areEqual("PullRequestReopened", EventName.PullRequestReopened);
    Assert.areEqual("BranchPushed", EventName.BranchPushed);
    Assert.areEqual("TeammatePullRequestsChanged", EventName.TeammatePullRequestsChanged);
    Assert.areEqual("TeammateIssuesChanged", EventName.TeammateIssuesChanged);
    Assert.areEqual("BackgroundTaskUpdated", EventName.BackgroundTaskUpdated);
    Assert.areEqual("RemindersChanged", EventName.RemindersChanged);
    Assert.areEqual("WorkChecksChanged", EventName.WorkChecksChanged);
    Assert.areEqual("BackgroundTaskOutput", EventName.BackgroundTaskOutput);
    Assert.areEqual("ProjectsLayoutUpdated", EventName.ProjectsLayoutUpdated);
    Assert.areEqual("ProjectFolderChanged", EventName.ProjectFolderChanged);
    Assert.areEqual("AttachedFolderChanged", EventName.AttachedFolderChanged);
    Assert.areEqual("UsedTeammatesChanged", EventName.UsedTeammatesChanged);
    Assert.areEqual("BackgroundTasksCleared", EventName.BackgroundTasksCleared);
    Assert.areEqual("PlansCleared", EventName.PlansCleared);
    Assert.areEqual("MessagesMoved", EventName.MessagesMoved);
    Assert.areEqual("PanelRequested", EventName.PanelRequested);
    Assert.areEqual("WindowReloadRequested", EventName.WindowReloadRequested);
    Assert.areEqual("WaitingMessagesChanged", EventName.WaitingMessagesChanged);
    Assert.areEqual("PlanUsageUpdated", EventName.PlanUsageUpdated);
    Assert.areEqual("PlanUsageCleared", EventName.PlanUsageCleared);
    Assert.areEqual("ProviderKindsChanged", EventName.ProviderKindsChanged);
    Assert.areEqual("OrganizationChanged", EventName.OrganizationChanged);
    Assert.areEqual("OrganizationLayoutUpdated", EventName.OrganizationLayoutUpdated);
    Assert.areEqual("MessageSending", EventName.MessageSending);
    Assert.areEqual("MessageSendAbandoned", EventName.MessageSendAbandoned);
    Assert.areEqual("PersonFlagsChanged", EventName.PersonFlagsChanged);
    Assert.areEqual("NotPutBackChanged", EventName.NotPutBackChanged);
    Assert.areEqual("DailyBackupChanged", EventName.DailyBackupChanged);
    Assert.areEqual("OutsideConnectionChanged", EventName.OutsideConnectionChanged);
    Assert.areEqual("WorksChanged", EventName.WorksChanged);
  }

  @TestMethod
  public valuesAreDistinct(): void {
    const values = Object.values(EventName);

    Assert.areEqual(values.length, new Set(values).size);
  }
}
