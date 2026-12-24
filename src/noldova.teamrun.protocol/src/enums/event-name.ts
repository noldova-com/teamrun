/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export enum EventName {
  StateInvalidated = "StateInvalidated",
  StateResyncRequested = "StateResyncRequested",
  MessageCreated = "MessageCreated",
  MessageUpdated = "MessageUpdated",
  MessagesMoved = "MessagesMoved",
  DetailAppended = "DetailAppended",
  DetailUpdated = "DetailUpdated",
  ReplyThinking = "ReplyThinking",
  ReplyCheckpointStarted = "ReplyCheckpointStarted",
  ReplyCheckpointEnded = "ReplyCheckpointEnded",
  ReplyCompactionStarted = "ReplyCompactionStarted",
  ReplyCompactionEnded = "ReplyCompactionEnded",
  ReplyRetrying = "ReplyRetrying",
  ReplyRetryEnded = "ReplyRetryEnded",
  ApprovalCreated = "ApprovalCreated",
  ApprovalUpdated = "ApprovalUpdated",
  ProviderUpdated = "ProviderUpdated",
  ProviderSignInsChanged = "ProviderSignInsChanged",
  ProviderKindInstallationChanged = "ProviderKindInstallationChanged",
  ProviderKindsChanged = "ProviderKindsChanged",
  ApiKeysChanged = "ApiKeysChanged",
  InstructionsChanged = "InstructionsChanged",
  SignInLink = "SignInLink",
  ChatRewound = "ChatRewound",
  ChatDeleted = "ChatDeleted",
  PullRequestCreated = "PullRequestCreated",
  PullRequestReleased = "PullRequestReleased",
  BranchPushed = "BranchPushed",
  TeammatePullRequestsChanged = "TeammatePullRequestsChanged",
  PlanUsageUpdated = "PlanUsageUpdated",
  BackgroundTaskUpdated = "BackgroundTaskUpdated",
  BackgroundTaskOutput = "BackgroundTaskOutput",
  ProjectsLayoutUpdated = "ProjectsLayoutUpdated",
  ProjectFolderChanged = "ProjectFolderChanged",
  AttachedFolderChanged = "AttachedFolderChanged",
  ComposerDefaultUpdated = "ComposerDefaultUpdated",
  BackgroundTasksCleared = "BackgroundTasksCleared",
  RemindersChanged = "RemindersChanged",
  PlansCleared = "PlansCleared",
  PanelRequested = "PanelRequested",
  WindowReloadRequested = "WindowReloadRequested",
  WaitingMessagesChanged = "WaitingMessagesChanged",
  PersonFlagsChanged = "PersonFlagsChanged",
  OrganizationChanged = "OrganizationChanged",
  OrganizationRemoved = "OrganizationRemoved",
  OrganizationLayoutUpdated = "OrganizationLayoutUpdated",
  MessageSending = "MessageSending",
  MessageSendAbandoned = "MessageSendAbandoned",
  DailyBackupChanged = "DailyBackupChanged"
}
