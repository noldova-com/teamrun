/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import {
  AbilityCell,
  AbilitySource,
  Approval,
  ApprovalKind,
  ApprovalListParams,
  ApprovalOption,
  ApprovalOutcome,
  type BackgroundTask,
  BackgroundTaskPage,
  ApprovalScope,
  ApprovalStatus,
  AttachedFolderState,
  AttachmentInput,
  AuthStatus,
  ChatCreateParams,
  ChatIdParams,
  ChatRemindersPayload,
  ChatResponderParams,
  Chat,
  ChatListParams,
  ChatListPart,
  ChatMember,
  ChatResponder,
  ChatScratch,
  type Department,
  DetailKind,
  Draft,
  DraftSaveParams,
  DraftState,
  Harness,
  Message,
  MessageAttachment,
  MessageAuthor,
  MessageDetail,
  MessageIdParams,
  MessagePage,
  MessageSender,
  MessageStatus,
  MethodName,
  TeammateIssueList,
  TeammatePullRequestList,
  ObservedSettings,
  NodeType,
  Organization,
  OrganizationLayoutSaveParams,
  NotPutBackList,
  PersonFlagList,
  Project,
  ProjectListing,
  ProjectsLayoutSaveParams,
  Provenance,
  Provider,
  ProviderAbilities,
  ProviderAbility,
  ProviderProfileDiscovery,
  ProviderSignIns,
  ProviderKind,
  ProviderProfile,
  ProviderMode,
  ProviderModel,
  ProviderModelList,
  RequestedSettings,
  Resources as ProtocolResources,
  Teammate,
  type TeammatePlacement,
  UnusedCheckpointsDeleteResult,
  UnusedCheckpointsOutcome,
  UnusedFiles,
  UnusedFilesParams,
  UsedTeammatesPayload,
  WaitingMessagesPayload,
  WorkCheckChanges,
  WorkChecksPayload
} from "@noldova/teamrun.protocol";

import { FakeWindowPartContext } from "./fake-window-part-context.fixture";

export class SampleData {
  public static readonly timestamp: string = "2026-09-10T08:00:00.000Z";
  public static readonly touchedAt: string = "2026-09-20T08:00:00.000Z";
  public static readonly codex: ProviderKind = ProviderKind.fromJson({
    ...new ProviderKind("codex", "Codex", true, false, null, new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex")).withNamesChats(true).toJson(),
    offersUsageResets: true
  });
  public static readonly claude: ProviderKind = new ProviderKind("claude", "Claude Code", true);
  public static readonly provider: Provider =
    new Provider("a1", "codex", "Work", "D:\\profiles\\codex", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null, SampleData.timestamp);
  public static readonly project: Project = new Project("p1", "repo", "D:\\repo", SampleData.timestamp);
  public static readonly otherProject: Project = new Project("p2", "other", "D:\\other", SampleData.timestamp);
  public static readonly teammate: Teammate = new Teammate("alice", "Alice", null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp);
  public static readonly conversation: Chat =
    new Chat("c1", "p1", "First", SampleData.timestamp, SampleData.timestamp, false, null, new ChatResponder(SampleData.teammate.id));
  public static readonly userMessage: Message =
    new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "hello")], null, SampleData.timestamp, null,
      SampleData.timestamp);
  public static readonly provenance: Provenance =
    new Provenance("a1", new RequestedSettings("codex", "gpt-5", "high"), new ObservedSettings("codex", "gpt-5", null, "1.0"), "s1", false);
  public static readonly reply: Message =
    new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);
  public static readonly approval: Approval = new Approval(
    "ap1",
    "m2",
    ApprovalKind.Command,
    "exec",
    "run tests",
    null,
    [new ApprovalOption("yes", "Approve", ApprovalOutcome.Approved, ApprovalScope.Once), new ApprovalOption("no", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)],
    ApprovalStatus.Pending,
    null,
    SampleData.timestamp,
    null);

  public static readonly departmentType: NodeType = new NodeType("department", "Department", null, null, SampleData.timestamp, SampleData.timestamp);
  public static readonly attachedChats: readonly Chat[] = [
    new Chat("c5", null, "Site", "2026-09-13T08:00:00.000Z", "2026-09-13T08:00:00.000Z", false, null, null, false, "/data/chats/c5")
      .withAttachedFolder("D:/site", SampleData.timestamp),
    new Chat("c6", null, "Other", "2026-09-12T08:00:00.000Z", "2026-09-12T08:00:00.000Z", false, null, null, false, "/data/chats/c6")
      .withAttachedFolder("E:/other", SampleData.timestamp)];

  public static organizationOf(departments: readonly Department[], placements: readonly TeammatePlacement[]): Organization {
    return new Organization(ProtocolResources.defaultOrganizationId, "My organization", null, 0, SampleData.timestamp, SampleData.timestamp, [SampleData.departmentType], departments, placements);
  }

  public static abilities(overrides: Partial<Record<ProviderAbility, AbilityCell>> = {}): ProviderAbilities {
    return ProviderAbilities.fromJson({ [ProtocolResources.cellsField]: Object.fromEntries(Object.values(ProviderAbility)
      .map(t => [t, (overrides[t] ?? AbilityCell.works(AbilitySource.Acp)).toJson()])) });
  }

  public static detail(sequence: number, kind: DetailKind, text: string): MessageDetail {
    return new MessageDetail(sequence, kind, text, null, SampleData.timestamp);
  }

  public static wake(id: string, conversationId: string, sequence: number, text: string): Message {
    return new Message(id, conversationId, sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, text, { source: "chatWake", wakeId: `${id}-wake` }, SampleData.timestamp)],
      null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], new MessageSender(conversationId, null, "TeamRun"));
  }

  public static page(messages: readonly Message[], hasEarlier: boolean, hasLater: boolean): MessagePage {
    return new MessagePage(messages, hasEarlier, hasLater, Math.max(-1, ...messages.map(t => t.sequence)) + 1);
  }

  public static tasks(tasks: readonly BackgroundTask[], hasLater: boolean = false,
    count: number = tasks.filter(t => !t.isRunning && Object.isNull(t.subAgentId)).length): JsonValue {
    return new BackgroundTaskPage(tasks, hasLater, count).toJson();
  }

  public static withMissingAttachedFolder(context: FakeWindowPartContext, folder: string): FakeWindowPartContext {
    return context.answer(MethodName.AttachedFolderList, () => SampleData.attachedChats.flatMap(t => Object.isNull(t.attachedFolder) ? []
      : [new AttachedFolderState(t.attachedFolder, t.attachedFolder === folder).toJson()]));
  }

  public static listed(project: Project, folderMissing: boolean = false): JsonValue {
    return new ProjectListing(project, folderMissing).toJson();
  }

  public static draftState(draft: Draft | null, revision: number = draft?.revision ?? 0): JsonValue {
    return new DraftState(revision, draft, null).toJson();
  }

  public static savedDraft(params: DraftSaveParams, revision: number): Draft {
    const directory = `D:/data/attachments/drafts/${params.chatId}/`;
    const attachments = params.attachments.map(t =>
      new MessageAttachment(t.name, t.mediaType, 0, t.path?.startsWith(directory) ? t.path : `${directory}${t.name}`));
    return new Draft(params.chatId, params.text, attachments, [], revision, SampleData.timestamp, params.answeredFlags);
  }

  public static keepCreatedEmpty(context: FakeWindowPartContext, create: (parameters: JsonValue) => Chat): FakeWindowPartContext {
    const created: Chat[] = [];
    return context
      .answer(MethodName.ChatCreate, t => {
        const { teammateId } = ChatCreateParams.fromJson(t);
        const started = create(t);
        const chat = Object.isNull(teammateId) || !Object.isNull(started.responder) ? started : started.withResponder(new ChatResponder(teammateId));
        created.push(chat);
        return chat.toJson();
      })
      .answer(MethodName.ChatListEmpty, t => created.filter(u => u.projectId === ChatListParams.fromJson(t).projectId).map(u => u.toJson()))
      .answer(MethodName.ChatRead, t => created.find(u => u.id === ChatIdParams.fromJson(t).chatId)?.toJson() ?? SampleData.chatOf(ChatIdParams.fromJson(t).chatId))
      .answer(MethodName.ChatTouch, t => SampleData.touched(created.find(u => u.id === ChatIdParams.fromJson(t).chatId)!).toJson());
  }

  public static touched(conversation: Chat): Chat {
    return conversation.withTitle(conversation.title, SampleData.touchedAt);
  }

  public static membersOf(chatId: string): JsonObject[] {
    return [new ChatMember(chatId, SampleData.teammate.id, SampleData.timestamp, null, false).toJson()];
  }

  public static createContext(): FakeWindowPartContext {
    let revision = 0;
    return new FakeWindowPartContext()
      .answer(MethodName.DraftRead, () => SampleData.draftState(null))
      .answer(MethodName.DraftSave, t => SampleData.savedDraft(DraftSaveParams.fromJson(t), ++revision).toJson())
      .answer(MethodName.DraftDiscard, () => SampleData.draftState(null, ++revision))
      .answer(MethodName.ReadingPositionList, () => [])
      .answer(MethodName.ReadingPositionSave, () => null)
      .answer(MethodName.RunOutputList, () => [])
      .answer(MethodName.PersonFlagList, () => new PersonFlagList([]).toJson())
      .answer(MethodName.WorkCheckList, t => new WorkChecksPayload(ChatIdParams.fromJson(t).chatId, [], false).toJson())
      .answer(MethodName.WorkCheckChanges, t => new WorkCheckChanges(MessageIdParams.fromJson(t).messageId, SampleData.timestamp, [], "k0").toJson())
      .answer(MethodName.NotPutBackList, () => new NotPutBackList([]).toJson())
      .answer(MethodName.TeammateIssueList, () => new TeammateIssueList([]).toJson())
      .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([], [], []).toJson())
      .answer(MethodName.RunOutputSave, () => null)
      .answerModule("teamrun.pageList", () => [])
      .answer(MethodName.AttachmentPrepare, t => {
        const input = AttachmentInput.fromJson(t);
        return new MessageAttachment(input.name, input.mediaType, 0, `D:/data/attachments/drafts/${input.name}`).toJson();
      })
      .answer(MethodName.AttachmentDiscard, () => null)
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), SampleData.claude.toJson()])
      .answer(MethodName.ProviderList, () => [SampleData.provider.toJson()])
      .answer(MethodName.ProviderSignInList, () => new ProviderSignIns([]).toJson())
      .answer(MethodName.AccountOrderList, () => [])
      .answer(MethodName.ProviderRemovalPreview, () => [])
      .answer(MethodName.ModelListWaitList, () => [])
      .answer(MethodName.ProviderProfileDiscover, () => new ProviderProfileDiscovery([]).toJson())
      .answer(MethodName.TeammateList, () => [SampleData.teammate.toJson()])
      .answer(MethodName.UsedTeammateList, () => new UsedTeammatesPayload([]).toJson())
      .answer(MethodName.BackgroundTaskList, () => SampleData.tasks([]))
      .answer(MethodName.ReminderList, t => new ChatRemindersPayload(ChatIdParams.fromJson(t).chatId, []).toJson())
      .answer(MethodName.ChatListMembers, t => SampleData.membersOf(ChatIdParams.fromJson(t).chatId))
      .answer(MethodName.WaitingMessageList, t => new WaitingMessagesPayload(ChatIdParams.fromJson(t).chatId, []).toJson())
      .answer(MethodName.ChatResponderSet, t => SampleData.conversation.withResponder(ChatResponderParams.fromJson(t).responder).toJson())
      .answer(MethodName.ChatListEmpty, () => [])
      .answer(MethodName.ChatRead, t => SampleData.chatOf(ChatIdParams.fromJson(t).chatId))
      .answer(MethodName.ChatListArchived, () => new ChatListPart([], null).toJson())
      .answer(MethodName.ChatScratchRead, t => new ChatScratch(`/scratch/${ChatIdParams.fromJson(t).chatId}`, true, [], 0).toJson())
      .answer(MethodName.UnusedFilesRead, t => new UnusedFiles(UnusedFilesParams.fromJson(t).kind, "/unused", []).toJson())
      .answer(MethodName.UnusedCheckpointsList, () => [])
      .answer(MethodName.UnusedCheckpointsDelete, () => new UnusedCheckpointsDeleteResult(UnusedCheckpointsOutcome.Kept).toJson())
      .answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project)])
      .answer(MethodName.AttachedFolderList, () => [])
      .answer(MethodName.ProjectsLayoutRead, () => null)
      .answer(MethodName.ProjectsLayoutSave, t => ProjectsLayoutSaveParams.fromJson(t).layout)
      .answer(MethodName.OrganizationLayoutRead, () => null)
      .answer(MethodName.OrganizationLayoutSave, t => OrganizationLayoutSaveParams.fromJson(t).layout)
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.project.id ? [SampleData.conversation.toJson()] : [])
      .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage, SampleData.reply], false, false).toJson())
      .answer(MethodName.MessageListOpen, () => [])
      .answer(MethodName.ApprovalListPending, () => [])
      .answer(MethodName.ProviderKindInstallationList, () => [])
      .answer(MethodName.ProviderKindInstallationCheck, () => [])
      .answer(MethodName.PlanUsageList, () => [])
      .answer(MethodName.PlanUsageRead, () => null)
      .answer(MethodName.TeammateUsageList, () => [])
      .answer(MethodName.TeammateChatSettingsList, () => [])
      .answer(MethodName.ApprovalList, t => ApprovalListParams.fromJson(t).chatId === SampleData.reply.chatId ? [SampleData.approval.toJson()] : [])
      .answerModule("terminal.sessions", () => ({ sessions: [] }))
      .answerModule("terminal.closeOwner", () => null)
      .answerModule("terminal.showOwner", () => null)
      .answerModule("computer-use.borderColorSet", () => null)
      .answer(MethodName.ProviderModelCatalog, () => SampleData.catalog(["gpt-5", "gpt-5-mini"].map((id, index) => new ProviderModel(id, id, "Fixture", ["medium", "high"], index === 0, null, true))));
  }

  public static chatOf(chatId: string): JsonObject {
    return (chatId === SampleData.conversation.id ? SampleData.conversation
      : new Chat(chatId, null, "New chat", SampleData.timestamp, SampleData.timestamp)).toJson();
  }

  public static catalog(models: readonly ProviderModel[], signedIn: boolean | null = true, empty: boolean = false, planName: string | null = null,
    awaitsTurn: boolean = false, modes: readonly ProviderMode[] = [], defaultMode: string | null = null, defaultTakesListedEfforts: boolean = false,
    planMode: string | null = null): JsonObject {
    return new ProviderModelList(models, signedIn, empty, planName, awaitsTurn, modes, defaultMode, defaultTakesListedEfforts, planMode).toJson();
  }

  public static withStatus(message: Message, status: MessageStatus, details: readonly MessageDetail[] = message.details): Message {
    const active = status === MessageStatus.Pending || status === MessageStatus.Running || status === MessageStatus.AwaitingApproval;
    const endedAt = active ? null : SampleData.timestamp;
    const startedAt = message.author !== MessageAuthor.Provider || status === MessageStatus.Pending ? null : message.startedAt ?? message.createdAt;
    return new Message(message.id, message.chatId, message.sequence, message.author, message.inReplyTo, status, details, message.provenance,
      message.createdAt, startedAt, endedAt, [], message.teammateId, message.teammateName);
  }

  public static replyWithSpeed(requested: string | null, served: string | null, unavailable: string | null): Message {
    const provenance = new Provenance("a1", new RequestedSettings("codex", "gpt-5", "high", requested),
      new ObservedSettings("codex", "gpt-5", "high", "1.0", false, served, unavailable), "s1", false);
    return new Message("r1", "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed, [], provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp, [], "alice", "Alice");
  }
}
