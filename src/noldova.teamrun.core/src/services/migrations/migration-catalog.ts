/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlMigration } from "@noldova/context.data.sql";

import { AccountOrdersMigration } from "../../models/migrations/account-orders-migration.js";
import { AccountLimitsMigration } from "../../models/migrations/account-limits-migration.js";
import { FreedOrganizationChatsMigration } from "../../models/migrations/freed-organization-chats-migration.js";
import { SustainAttemptReasonsMigration } from "../../models/migrations/sustain-attempt-reasons-migration.js";
import { SustainAttemptsMigration } from "../../models/migrations/sustain-attempts-migration.js";
import { AcpAgentsMigration } from "../../models/migrations/acp-agents-migration.js";
import { ApprovalScopesMigration } from "../../models/migrations/approval-scopes-migration.js";
import { ArchivedChatsMigration } from "../../models/migrations/archived-chats-migration.js";
import { BackgroundTasksMigration } from "../../models/migrations/background-tasks-migration.js";
import { ChatLayoutNamesMigration } from "../../models/migrations/chat-layout-names-migration.js";
import { ChatNamesMigration } from "../../models/migrations/chat-names-migration.js";
import { ChatTitlesMigration } from "../../models/migrations/chat-titles-migration.js";
import { ChatWakesMigration } from "../../models/migrations/chat-wakes-migration.js";
import { DraftWritesMigration } from "../../models/migrations/draft-writes-migration.js";
import { DraftsMigration } from "../../models/migrations/drafts-migration.js";
import { ForgottenSessionsMigration } from "../../models/migrations/forgotten-sessions-migration.js";
import { InitialMigration } from "../../models/migrations/initial-migration.js";
import { PreferencesMigration } from "../../models/migrations/preferences-migration.js";
import { ProjectlessConversationsMigration } from "../../models/migrations/projectless-conversations-migration.js";
import { ProviderNamesMigration } from "../../models/migrations/provider-names-migration.js";
import { ReadingPositionsMigration } from "../../models/migrations/reading-positions-migration.js";
import { ReplyIdentityMigration } from "../../models/migrations/reply-identity-migration.js";
import { ReplyCheckpointsMigration } from "../../models/migrations/reply-checkpoints-migration.js";
import { SharedMcpServersMigration } from "../../models/migrations/shared-mcp-servers-migration.js";
import { TeammatesMigration } from "../../models/migrations/teammates-migration.js";
import { RunOutputsMigration } from "../../models/migrations/run-outputs-migration.js";
import { MessageFactsMigration } from "../../models/migrations/message-facts-migration.js";
import { MessageLightsMigration } from "../../models/migrations/message-lights-migration.js";
import { MessageTextMigration } from "../../models/migrations/message-text-migration.js";
import { WaitingMessagesMigration } from "../../models/migrations/waiting-messages-migration.js";
import { HandoverSummariesMigration } from "../../models/migrations/handover-summaries-migration.js";
import { HandoverSummaryKindsMigration } from "../../models/migrations/handover-summary-kinds-migration.js";
import { BranchPushesMigration } from "../../models/migrations/branch-pushes-migration.js";
import { ChatInheritancesMigration } from "../../models/migrations/chat-inheritances-migration.js";
import { CheckpointFoldersMigration } from "../../models/migrations/checkpoint-folders-migration.js";
import { DepartmentsMigration } from "../../models/migrations/departments-migration.js";
import { NodeTypeColorsMigration } from "../../models/migrations/node-type-colors-migration.js";
import { NodeTypesMigration } from "../../models/migrations/node-types-migration.js";
import { OrganizationMessagesDropMigration } from "../../models/migrations/organization-messages-drop-migration.js";
import { OrganizationMessagesMigration } from "../../models/migrations/organization-messages-migration.js";
import { TeammateLastRepliesMigration } from "../../models/migrations/teammate-last-replies-migration.js";
import { TeammatePlacementsMigration } from "../../models/migrations/teammate-placements-migration.js";
import { OrganizationsMigration } from "../../models/migrations/organizations-migration.js";
import { UniqueIndexNamesMigration } from "../../models/migrations/unique-index-names-migration.js";
import { ClearedPlansMigration } from "../../models/migrations/cleared-plans-migration.js";
import { PlacementNameOrderMigration } from "../../models/migrations/placement-name-order-migration.js";
import { ApiKeysMigration } from "../../models/migrations/api-keys-migration.js";
import { RemovedApiKeyDigestsMigration } from "../../models/migrations/removed-api-key-digests-migration.js";
import { InstructionEditsMigration } from "../../models/migrations/instruction-edits-migration.js";
import { CreatedPullRequestsMigration } from "../../models/migrations/created-pull-requests-migration.js";
import { LimitPoolsMigration } from "../../models/migrations/limit-pools-migration.js";
import { KeptRepliesMigration } from "../../models/migrations/kept-replies-migration.js";
import { OwedComparisonsMigration } from "../../models/migrations/owed-comparisons-migration.js";
import { MessageContentsMigration } from "../../models/migrations/message-contents-migration.js";
import { ListedApprovalsIndexMigration } from "../../models/migrations/listed-approvals-index-migration.js";
import { OwedRemovalsMigration } from "../../models/migrations/owed-removals-migration.js";
import { OwedReclaimsMigration } from "../../models/migrations/owed-reclaims-migration.js";
import { CoalescedChangesMigration } from "../../models/migrations/coalesced-changes-migration.js";
import { HistoryIndexesMigration } from "../../models/migrations/history-indexes-migration.js";
import { MessageChangeIdsMigration } from "../../models/migrations/message-change-ids-migration.js";
import { NotPutBackMigration } from "../../models/migrations/not-put-back-migration.js";
import { OpenReplyStepsMigration } from "../../models/migrations/open-reply-steps-migration.js";
import { OrganizationChatRespondersMigration } from "../../models/migrations/organization-chat-responders-migration.js";
import { OrganizationChatTitlesMigration } from "../../models/migrations/organization-chat-titles-migration.js";
import { PersonFlagsMigration } from "../../models/migrations/person-flags-migration.js";
import { PlanRepliesIndexMigration } from "../../models/migrations/plan-replies-index-migration.js";
import { ProviderUpdatesMigration } from "../../models/migrations/provider-updates-migration.js";
import { SessionRemindersMigration } from "../../models/migrations/session-reminders-migration.js";
import { PushTextsMigration } from "../../models/migrations/push-texts-migration.js";
import { AutomationsMigration } from "../../models/migrations/automations-migration.js";
import { HeldRepliesMigration } from "../../models/migrations/held-replies-migration.js";
import { IssueDecisionsMigration } from "../../models/migrations/issue-decisions-migration.js";
import { RefusedWindowsMigration } from "../../models/migrations/refused-windows-migration.js";
import { SpaceMovesMigration } from "../../models/migrations/space-moves-migration.js";
import { TeammateIssuesMigration } from "../../models/migrations/teammate-issues-migration.js";
import { WorkChecksMigration } from "../../models/migrations/work-checks-migration.js";
import { WorkResultsMigration } from "../../models/migrations/work-results-migration.js";
import { WorksMigration } from "../../models/migrations/works-migration.js";
import { WrittenFoldersMigration } from "../../models/migrations/written-folders-migration.js";
import { ReplyPanelIndexesMigration } from "../../models/migrations/reply-panel-indexes-migration.js";

export class MigrationCatalog {
  public static readonly all: readonly SqlMigration[] = [new InitialMigration(), new TeammatesMigration(), new DraftsMigration(), new ApprovalScopesMigration(),
    new ForgottenSessionsMigration(), new PreferencesMigration(), new ReadingPositionsMigration(), new ProviderNamesMigration(),
    new ReplyCheckpointsMigration(), new ProjectlessConversationsMigration(), new SharedMcpServersMigration(),
    new ChatTitlesMigration(), new ChatNamesMigration(), new ChatLayoutNamesMigration(), new ChatWakesMigration(),
    new BackgroundTasksMigration(), new AcpAgentsMigration(), new ReplyIdentityMigration(),
    new WaitingMessagesMigration(), new RunOutputsMigration(),
    new MessageTextMigration(), new AccountLimitsMigration(), new SustainAttemptsMigration(),
    new SustainAttemptReasonsMigration(), new HandoverSummariesMigration(), new HandoverSummaryKindsMigration(),
    new CheckpointFoldersMigration(), new DepartmentsMigration(),
    new OrganizationMessagesMigration(), new TeammateLastRepliesMigration(), new TeammatePlacementsMigration(),
    new OrganizationMessagesDropMigration(), new OrganizationsMigration(), new UniqueIndexNamesMigration(), new NodeTypesMigration(),
    new ClearedPlansMigration(), new PlacementNameOrderMigration(), new ApiKeysMigration(),
    new ReplyPanelIndexesMigration(), new OrganizationChatTitlesMigration(), new PlanRepliesIndexMigration(), new CreatedPullRequestsMigration(),
    new ListedApprovalsIndexMigration(), new RemovedApiKeyDigestsMigration(), new NodeTypeColorsMigration(), new InstructionEditsMigration(),
    new OwedReclaimsMigration(), new CoalescedChangesMigration(), new HistoryIndexesMigration(), new OpenReplyStepsMigration(),
    new PersonFlagsMigration(), new BranchPushesMigration(), new MessageChangeIdsMigration(), new DraftWritesMigration(),
    new LimitPoolsMigration(), new MessageFactsMigration(), new MessageContentsMigration(),
    new OwedRemovalsMigration(), new SessionRemindersMigration(), new ProviderUpdatesMigration(),
    new KeptRepliesMigration(), new WrittenFoldersMigration(), new NotPutBackMigration(),
    new OrganizationChatRespondersMigration(), new ChatInheritancesMigration(),
    new OwedComparisonsMigration(), new TeammateIssuesMigration(), new SpaceMovesMigration(),
    new FreedOrganizationChatsMigration(), new PushTextsMigration(), new IssueDecisionsMigration(), new HeldRepliesMigration(),
    new RefusedWindowsMigration(), new ArchivedChatsMigration(), new AccountOrdersMigration(), new WorkChecksMigration(),
    new AutomationsMigration(), new WorksMigration(), new WorkResultsMigration(), new MessageLightsMigration()];
}
