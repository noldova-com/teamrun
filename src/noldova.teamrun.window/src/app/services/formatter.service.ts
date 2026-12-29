/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable } from "@angular/core";
import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type ChatMemberSettings, DetailKind, FileChangeReader, type FileChangeSummary, JsonDepth, type Message, MessageAuthor, MessageDetail, MessageStatus, type PermissionPayload,
  PlanStep as ReplyPlanStep, PlanStepStatus as ReplyPlanStepStatus, type Provider, ProviderContextWindows, type ProviderKind, ProviderModel, ReplyAction, ReplyPlan, type ReplyRetryingPayload,
  Resources as ProtocolResources, SubAgent, type Teammate,
  ShownSize, TeammateName, WrittenImageReader } from "@noldova/teamrun.protocol";
import { MessageAuthor as Author, MessageAuthorKind, Plan, PlanStep, ToolCall, ToolCallInput, ToolCallKind, ToolCallOutputState, ToolCallStatus } from "@noldova/ui.components.angular";

import { PageCardComponent } from "../components/pages/page-card/page-card.component";
import { ReplyActivity } from "../enums/reply-activity";
import { SegmentKind } from "../enums/segment-kind";
import { StepCategory } from "../enums/step-category";
import { ActivityEntry } from "../models/activity-entry";
import { ActivityStep } from "../models/activity-step";
import { BrowserStep } from "../models/browser-step";
import type { ChatThread } from "../models/chat-thread";
import { MissingImage } from "../models/missing-image";
import { ModelCatalog } from "../models/model-catalog";
import { ReplyFold } from "../models/reply-fold";
import { ReplySegment } from "../models/reply-segment";
import { SearchMatch } from "../models/search-match";
import { SentMessage } from "../models/sent-message";
import { StepRoster } from "../models/step-roster";
import { StepCuts } from "../models/step-cuts";
import { SustainHandover } from "../models/sustain-handover";
import { SustainNote } from "../models/sustain-note";
import type { ToolStepWords } from "../models/tool-step-words";
import { AskedMessage } from "../models/asked-message";
import { WakeChat } from "../models/wake-chat";
import { WakeEnding } from "../models/wake-ending";
import { WakeReceived } from "../models/wake-received";
import { WakeReply } from "../models/wake-reply";
import { WakeTask } from "../models/wake-task";
import { ViewedImage } from "../models/viewed-image";
import { Resources } from "../../resources";
import { ChatDetails } from "./chat-details";
import type { ClippedContentService } from "./clipped-content.service";
import { TimeFormatService } from "./time-format.service";

@Injectable({ providedIn: "root" })
export class FormatterService {
  private static readonly unsentStatuses: ReadonlySet<ToolCallStatus> = new Set([ToolCallStatus.Failed, ToolCallStatus.Denied, ToolCallStatus.Cancelled]);
  private static readonly times: TimeFormatService = new TimeFormatService();
  private static readonly steeredIntoHeld: WeakMap<Message, string | null> = new WeakMap();
  private readonly cutsHeld: WeakMap<MessageDetail, StepCuts> = new WeakMap();
  private readonly segmentsHeld: WeakMap<Message, readonly ReplySegment[]> = new WeakMap();
  private readonly activityHeld: WeakMap<readonly ReplySegment[], readonly ActivityEntry[]> = new WeakMap();
  private readonly newestHeld: WeakMap<readonly ActivityEntry[], number> = new WeakMap();

  public replyAuthor(message: Message, kinds: readonly ProviderKind[], providers: readonly Provider[], isUnavailable: boolean, color: number | null): Author {
    const name = this.authorLabel(message, kinds, providers);
    return new Author(this.replyAuthorId(message, kinds, providers), name, MessageAuthorKind.Agent, null, this.authorInitials(message.teammateId, name),
      color, null, isUnavailable);
  }

  public replyAuthorId(message: Message, kinds: readonly ProviderKind[], providers: readonly Provider[]): string {
    return message.teammateId ?? this.authorLabel(message, kinds, providers);
  }

  public authorInitials(teammateId: string | null, name: string): string {
    return TeammateName.initials(Object.isNull(teammateId) ? Resources.defaultTeammateLabel : name);
  }

  public authorLabel(message: Message, kinds: readonly ProviderKind[], providers: readonly Provider[]): string {
    const provenance = message.provenance;
    return this.authorName(message.author, message.sender?.name ?? null, message.teammateName, provenance?.providerId ?? null,
      Object.isNull(provenance) ? null : provenance.observed.kind ?? provenance.requested.kind, kinds, providers);
  }

  public authorName(author: MessageAuthor, senderName: string | null, teammateName: string | null, providerId: string | null, providerKind: string | null,
    kinds: readonly ProviderKind[], providers: readonly Provider[]): string {
    if (author === MessageAuthor.User)
      return senderName ?? Resources.youLabel;
    if (Object.isNull(providerKind))
      return Resources.teamRunLabel;
    return teammateName ?? this.providerLine(providerKind, providers.find(t => t.id === providerId), kinds);
  }

  public providerName(kind: string, kinds: readonly ProviderKind[]): string {
    return kinds.find(t => t.id === kind)?.displayName ?? kind;
  }

  public providerLine(kind: string, provider: Provider | undefined, kinds: readonly ProviderKind[]): string {
    const name = this.providerName(kind, kinds);
    return Object.isUndefined(provider) ? name : Resources.formatProviderChoice(name, provider.label);
  }

  public teammateSummary(teammate: Teammate, providers: readonly Provider[], kinds: readonly ProviderKind[], catalog?: ModelCatalog,
    thread: ChatThread | null = null, settings: ChatMemberSettings = teammate.settingsWith(null)): string {
    const provider = providers.find(t => t.id === teammate.providerId);
    const model = thread?.model ?? settings.model;
    return [this.teammateProvider(teammate, providers, kinds),
      this.modelName(model, provider?.kind ?? null, kinds, catalog),
      ModelCatalog.effortNameIn(catalog, model, thread?.effort ?? settings.effort)].join(Resources.titleSeparator);
  }

  public teammateProvider(teammate: Teammate, providers: readonly Provider[], kinds: readonly ProviderKind[]): string {
    const provider = providers.find(t => t.id === teammate.providerId);
    return Object.isUndefined(provider) ? Resources.unavailableTeammateLabel : this.providerLine(provider.kind, provider, kinds);
  }

  public teammateModel(teammate: Teammate, providers: readonly Provider[], kinds: readonly ProviderKind[], catalog?: ModelCatalog): string {
    return this.modelName(teammate.model, providers.find(t => t.id === teammate.providerId)?.kind ?? null, kinds, catalog);
  }

  public modelName(model: string | null, kind: string | null, kinds: readonly ProviderKind[], catalog?: ModelCatalog, listedDefault: string | null = null): string {
    return Object.isNull(model) ? kinds.find(t => t.id === kind)?.defaultModelName ?? listedDefault ?? Resources.providerDefaultModel
      : FormatterService.listedName(model, catalog);
  }

  public isActive(message: Message): boolean {
    return message.status === MessageStatus.Pending || message.status === MessageStatus.Running || message.status === MessageStatus.AwaitingApproval;
  }

  public rosterOf(message: Message, teammates: readonly Teammate[]): StepRoster {
    return this.isActive(message) ? new StepRoster(teammates, message.teammateId) : StepRoster.none;
  }

  public canStop(message: Message): boolean {
    return this.isActive(message) || message.details.some(t => this.subAgentOf(t)?.isRunning === true);
  }

  public stoppableOf(members: readonly Message[]): readonly Message[] {
    const active = members.filter(t => this.isActive(t));
    const running = active.filter(t => t.status === MessageStatus.Running);
    const started = running.length > 0 ? running : active.filter(t => !this.isWaitingForTurn(t));
    return started.length > 0 ? started : active.length > 0 ? active : members.filter(t => this.canStop(t));
  }

  public waitsOn(message: Message, askers: ReadonlySet<string | null> | null): boolean {
    return message.status === MessageStatus.AwaitingApproval || (!this.isActive(message) && !Object.isNull(askers));
  }

  public isWaitingForTurn(message: Message): boolean {
    return message.status === MessageStatus.Pending;
  }

  public isAnswer(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Text || detail.kind === DetailKind.Error;
  }

  public answers(message: Message): readonly MessageDetail[] {
    return message.details.filter(t => this.isAnswer(t));
  }

  public textStepOf(message: Message, phrase: string | null): number | null {
    if (String.isNullOrWhitespace(phrase))
      return null;
    const text = message.details.find(t => t.kind === DetailKind.Text && !Object.isNull(SearchMatch.rangeOf(t.text, phrase)));
    return (text ?? this.sentOf(message, this.activity(message)).find(t => !Object.isNull(SearchMatch.rangeOf(t.text, phrase))))?.sequence ?? null;
  }

  public isGeneratedImage(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.itemTypeField] === Resources.imageGenerationItemType;
  }

  public isHandOffNote(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.sourceField] === Resources.handOffSource;
  }

  public static plainTextOf(text: string): string {
    const lines: string[] = [];
    let fence = String.empty;
    let depth = 0;
    let header = String.empty;
    let isInTable = false;
    for (const line of text.split(Resources.lineSeparator)) {
      if (fence.length > 0) {
        const code = FormatterService.unquotedOf(line, depth);
        const closing = Resources.markdownFenceClosePattern.exec(code);
        const mark = Object.isNull(closing) ? String.empty : String(closing[1]);
        if (mark.startsWith(fence))
          fence = String.empty;
        else
          lines.push(code);
        continue;
      }
      const unmarked = line.replace(Resources.markdownBlockMarkPattern, String.empty);
      const opening = Resources.markdownFenceOpenPattern.exec(unmarked);
      if (Object.isNull(opening) && !isInTable && header.includes(Resources.markdownCellMark) && Resources.markdownTableRulePattern.test(unmarked)) {
        lines.splice(-1, 1, FormatterService.cellsOf(header));
        isInTable = true;
        continue;
      }
      isInTable &&= Object.isNull(opening) && !String.isNullOrWhitespace(unmarked);
      header = Object.isNull(opening) ? unmarked : String.empty;
      if (isInTable)
        lines.push(FormatterService.cellsOf(unmarked));
      else if (Object.isNull(opening))
        lines.push(FormatterService.plainOf(unmarked));
      else {
        fence = String(opening[1]);
        depth = line.slice(0, line.length - unmarked.length).split(Resources.markdownQuoteMark).length - 1;
      }
    }
    return lines.join(Resources.lineSeparator);
  }

  private static cellsOf(row: string): string {
    return row.trim().replace(Resources.markdownRowEdgePattern, String.empty).split(Resources.markdownCellPattern)
      .map(t => FormatterService.plainOf(t.trim().replaceAll(Resources.markdownEscapedCellMark, Resources.markdownCellMark))).join(Resources.tabCharacter);
  }

  private static unquotedOf(line: string, depth: number): string {
    let unquoted = line;
    for (let level = 0; level < depth; level++)
      unquoted = unquoted.replace(Resources.markdownQuoteMarkPattern, String.empty);
    return unquoted;
  }

  public static usageHandOffOf(message: Message): MessageDetail | null {
    return message.author === MessageAuthor.User ? null
      : message.details.find(t => FormatterService.payloadOf(t)?.[Resources.sourceField] === ProtocolResources.usageHandOffSource) ?? null;
  }

  public static teamRunNoteOf(message: Message): MessageDetail | null {
    return message.author !== MessageAuthor.TeamRun || message.details.some(t => t.kind === DetailKind.Text) ? null
      : message.details.find(t => t.kind === DetailKind.Note) ?? null;
  }

  public static repliedChatOf(message: Message): string {
    return FormatterService.wakeReceivedOf(message)?.chatId ?? message.chatId;
  }

  public static isWakeCut(message: Message): boolean {
    return FormatterService.wakeDetailOf(message)?.isPartial === true;
  }

  public static wakeReceivedOf(message: Message): WakeReceived | null {
    const detail = FormatterService.wakeDetailOf(message);
    const payload = Object.isNull(detail) ? null : FormatterService.payloadOf(detail);
    if (Object.isNull(detail) || Object.isNull(payload))
      return null;
    const end = payload[ProtocolResources.wakeEndField];
    const ended = Object.isString(end) ? end : null;
    const several = payload[ProtocolResources.wakeTasksField];
    if (Array.isArray(several)) {
      const tasks = several.filter(t => FormatterService.isJsonObject(t)).map(t => FormatterService.wakeTaskOf(t)).filter(t => !Object.isNull(t));
      return tasks.length === 0 ? null : new WakeReceived(null, [], ended, null, [], 1, tasks);
    }
    const task = payload[ProtocolResources.wakeTaskField];
    if (!Object.isUndefined(task) && FormatterService.isJsonObject(task)) {
      const ending = FormatterService.wakeTaskOf(task, message.author === MessageAuthor.User && !Object.isString(payload[ProtocolResources.wakeReplyField]));
      return Object.isNull(ending) ? null : new WakeReceived(null, [], ended, ending);
    }
    const chats = payload[ProtocolResources.wakeChatsField];
    if (Array.isArray(chats))
      return new WakeReceived(null, [], ended, null, chats.filter(t => FormatterService.isJsonObject(t)).flatMap(t => {
        const chatId = t[ProtocolResources.wakeChatField];
        const count = t[ProtocolResources.countField];
        const chatEnd = t[ProtocolResources.wakeEndField];
        return Object.isString(chatId) && Object.isNumber(count) && Object.isString(chatEnd) ? [new WakeChat(chatId, count, chatEnd)] : [];
      }));
    const chatId = payload[ProtocolResources.wakeChatField];
    const replies = payload[ProtocolResources.wakeRepliesField];
    if (!Object.isString(chatId) || !Array.isArray(replies)) {
      const sender = message.sender;
      if (message.author !== MessageAuthor.User || Object.isNull(sender))
        return null;
      if (sender.chatId !== message.chatId)
        return new WakeReceived(sender.chatId, [], FormatterService.oldWakeEndOf(detail.text), null);
      const kind = FormatterService.oldLostTaskOf(detail.text);
      return Object.isNull(kind) ? new WakeReceived(null, [], null, null) : new WakeReceived(null, [], ProtocolResources.wakeLostEnd, new WakeTask(kind, null, null, null));
    }
    return new WakeReceived(chatId, WakeReply.joinStops(replies.filter(t => FormatterService.isJsonObject(t)).flatMap(t => {
        const name = t[ProtocolResources.nameField];
        const status = t[ProtocolResources.statusField];
        const text = t[ProtocolResources.textField];
        return Object.isString(name) && FormatterService.isMessageStatus(status)
          ? [new WakeReply(name, status, Object.isString(text) ? text : null, FormatterService.wakeEndingOf(t, message.createdAt))] : [];
      })), ended, null, [], FormatterService.countOf(payload[ProtocolResources.countField]));
  }

  private static wakeEndingOf(reply: JsonObject, sentAt: string): WakeEnding | null {
    if (!Object.isString(reply[ProtocolResources.endingField]))
      return null;
    const reason = reply[ProtocolResources.reasonField];
    const stop = reply[ProtocolResources.stopField];
    const stoppedBy = reply[ProtocolResources.stoppedByField];
    const asked = reply[ProtocolResources.askedField];
    return new WakeEnding(Object.isString(reason) ? FormatterService.times.writtenText(reason, reply, sentAt) : null, Object.isString(stop) ? stop : null, Object.isString(stoppedBy) ? stoppedBy : null,
      Object.isString(asked) ? [new AskedMessage(asked, reply[ProtocolResources.unreadField] === true)] : []);
  }

  private static wakeTaskOf(task: JsonObject, isUnstarted: boolean = false): WakeTask | null {
    const kind = task[ProtocolResources.kindField];
    const name = task[ProtocolResources.nameField];
    const ended = task[ProtocolResources.endingField];
    const ending = isUnstarted && kind === ProtocolResources.wakeUnreachedTask && !Object.isString(ended) ? ProtocolResources.wakeNotStartedEnd : ended;
    const text = task[ProtocolResources.textField];
    const teammateName = task[ProtocolResources.teammateNameField];
    return Object.isString(kind) && Object.isString(name) ? new WakeTask(kind, name, Object.isString(ending) ? ending : null, Object.isString(text) ? text : null,
      Object.isString(teammateName) ? teammateName : null) : null;
  }

  public static wakeOriginOf(message: Message, held: (id: string) => Message | null): string | null {
    if (message.author !== MessageAuthor.Provider)
      return null;
    if (message.details.some(t => FormatterService.payloadOf(t)?.[Resources.sourceField] === Resources.wakeSource))
      return message.inReplyTo;
    if (Object.isNull(message.inReplyTo) || !message.details.some(t => FormatterService.payloadOf(t)?.[Resources.sourceField] === ProtocolResources.wakeReceivedSource))
      return null;
    const wake = held(message.inReplyTo);
    const payload = Object.isNull(wake) || !FormatterService.startsTurn(wake) ? null
      : wake.details.map(t => FormatterService.payloadOf(t)).find(t => t?.[Resources.sourceField] === ProtocolResources.chatWakeSource);
    const origin = payload?.[Resources.wakeSourceMessageField];
    return Object.isString(origin) ? origin : null;
  }

  public static startsTurn(message: Message): boolean {
    return message.author === MessageAuthor.User && message.details.some(t => {
      const payload = FormatterService.payloadOf(t);
      return payload?.[Resources.sourceField] === ProtocolResources.chatWakeSource && Object.isString(payload[ProtocolResources.wakeReplyField]);
    });
  }

  public static handoverOf(detail: MessageDetail): SustainHandover | null {
    const payload = FormatterService.payloadOf(detail);
    const carried = payload?.[Resources.sustainCarriedField];
    if (!Array.isArray(carried) || carried.length === 0)
      return null;
    const reads = payload?.[Resources.sustainReadsField];
    return new SustainHandover(carried.filter(t => Object.isString(t)), Object.isString(reads) ? reads : null);
  }

  public static sustainNoteOf(detail: MessageDetail): SustainNote {
    if (FormatterService.stopsSustain(detail))
      return new SustainNote(detail.sequence, Resources.usageStoppedGlyph, detail.text);
    const handover = FormatterService.handoverOf(detail);
    const payload = FormatterService.payloadOf(detail);
    const session = payload?.[Resources.sustainSessionField];
    if (Object.isUndefined(session))
      return new SustainNote(detail.sequence, Resources.usageHandedOffGlyph, detail.text, [], handover);
    const [full, resetsAt] = [payload?.[Resources.sustainFullField], payload?.[Resources.sustainResetsAtField]];
    const reset = Object.isString(full) && Object.isString(resetsAt) ? [FormatterService.resetOf(full, resetsAt, detail.createdAt)] : [];
    return new SustainNote(detail.sequence, Resources.usageHandedOffGlyph, Resources.formatSustainNote(FormatterService.times.time(detail.createdAt), detail.text),
      [...reset, ...Object.isString(session) ? [session] : []], handover);
  }

  private static resetOf(full: string, resetsAt: string, writtenAt: string): string {
    const isSameDay = new Date(resetsAt).toDateString() === new Date(writtenAt).toDateString();
    return Resources.formatSustainReset(full, ProtocolResources.formatWrittenTime(FormatterService.times.timeOn(resetsAt, writtenAt), isSameDay));
  }

  public static stopsSustain(detail: MessageDetail): boolean {
    return FormatterService.payloadOf(detail)?.[Resources.sustainStoppedField] === true;
  }

  public static handsOff(detail: MessageDetail): boolean {
    return FormatterService.payloadOf(detail)?.[ProtocolResources.handedOffField] === true;
  }

  public static isUrgent(message: Message): boolean {
    return message.details.some(t => FormatterService.payloadOf(t)?.[ProtocolResources.urgentField] === true);
  }

  public static isSteered(message: Message): boolean {
    return message.details.some(t => FormatterService.payloadOf(t)?.[ProtocolResources.steeredField] === true);
  }

  public static steeredAtOf(message: Message): number {
    return Date.parse(message.details.find(t => Object.isString(FormatterService.payloadOf(t)?.[Resources.steeredIntoField]))?.createdAt ?? message.createdAt);
  }

  public static isPersonsSteer(steer: Message): boolean {
    return Object.isNull(steer.sender) || steer.sender.chatId === steer.chatId || steer.sender.outside;
  }

  public static startedElsewhereOf(message: Message): WakeReceived | null {
    const { sender } = message;
    if (message.author !== MessageAuthor.User || Object.isNull(sender) || sender.outside || sender.chatId === message.chatId)
      return null;
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(String.fromCharCode(10, 10));
    return new WakeReceived(sender.chatId, [new WakeReply(sender.name, MessageStatus.Completed, text)], null, null);
  }

  public static steeredIntoOf(message: Message): string | null {
    if (message.author !== MessageAuthor.User)
      return null;
    const known = FormatterService.steeredIntoHeld.get(message);
    if (!Object.isUndefined(known))
      return known;
    const replyId = message.details.filter(t => t.kind === DetailKind.Text)
      .map(t => FormatterService.payloadOf(t)?.[Resources.steeredIntoField]).find(t => Object.isString(t)) ?? null;
    FormatterService.steeredIntoHeld.set(message, replyId);
    return replyId;
  }

  public isWakeReceivedNote(detail: MessageDetail): boolean {
    return FormatterService.payloadOf(detail)?.[Resources.sourceField] === ProtocolResources.wakeReceivedSource;
  }

  public isWakeNote(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.sourceField] === Resources.wakeSource;
  }

  public isResumeNote(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.sourceField] === Resources.resumeSource;
  }

  public isSustainNote(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.sourceField] === Resources.sustainSource;
  }

  public isWorkingTreeEvidence(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.sourceField] === Resources.workingTreeSource;
  }

  public isUnseenNote(detail: MessageDetail): boolean {
    return this.isWakeNote(detail) || this.isWakeReceivedNote(detail) || this.isWorkingTreeEvidence(detail);
  }

  public isWrittenNote(detail: MessageDetail): boolean {
    return !detail.isNested && this.isNoteAlone(detail);
  }

  private isNoteAlone(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.Note && !this.isUnseenNote(detail) && Object.isNull(this.toolName(detail))
      && Object.isNull(FormatterService.toolUseIdOf(detail)) && !Object.isString(FormatterService.payloadOf(detail)?.[Resources.itemTypeField]);
  }

  public changesNotesOf(message: Message): readonly string[] {
    return FormatterService.shownChangesNotes(message, false).map(t => t.text);
  }

  public showsTooLargeNote(message: Message): boolean {
    return FormatterService.shownChangesNotes(message, true).length > 0;
  }

  public offersNewSession(detail: MessageDetail): boolean {
    return FormatterService.offers(detail, ReplyAction.NewSession);
  }

  public offersSignIn(detail: MessageDetail): boolean {
    return FormatterService.offers(detail, ReplyAction.SignIn);
  }

  public offersRestore(detail: MessageDetail): boolean {
    return FormatterService.offers(detail, ReplyAction.RestoreBackup);
  }

  public failedSessionOf(detail: MessageDetail): string | null {
    const session = FormatterService.payloadOf(detail)?.[ProtocolResources.nativeSessionIdField];
    return Object.isString(session) ? session : null;
  }

  private static offers(detail: MessageDetail, action: ReplyAction): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[ProtocolResources.actionField] === action;
  }

  public usedUpUntilOf(detail: MessageDetail | null): string | null | undefined {
    const payload = detail?.payload ?? null;
    if (!FormatterService.isJsonObject(payload) || payload[ProtocolResources.usedUpField] !== true || payload[Resources.sustainStoppedField] === true)
      return undefined;
    const until = payload[ProtocolResources.usedUpUntilField];
    return Object.isString(until) ? until : null;
  }

  public segments(message: Message): readonly ReplySegment[] {
    const held = this.segmentsHeld.get(message);
    if (!Object.isUndefined(held))
      return held;
    const segments = this.segmentsOf(message);
    this.segmentsHeld.set(message, segments);
    return segments;
  }

  public emptyTextOf(message: Message): MessageDetail | null {
    const last = this.answers(message).findLast(t => !t.isNested);
    if (message.author !== MessageAuthor.Provider || last?.kind !== DetailKind.Text || last.isPartial)
      return null;
    const text = last.text.trim();
    const isEmpty = message.status === MessageStatus.Completed ? ChatDetails.isEmptyText(text)
      : message.status === MessageStatus.Running && ChatDetails.startsEmptyText(text);
    return isEmpty && !this.hasWrittenNote(message) ? last : null;
  }

  public hasWrittenNote(message: Message): boolean {
    return message.details.some(t => this.isWrittenNote(t));
  }

  public planOf(message: Message, source: Message = message): ReplyPlan | null {
    return this.planAsShown(ReplyPlan.ofDetails(message.details), this.isActive(source));
  }

  public checklistOf(plan: ReplyPlan | null): Plan | null {
    return Object.isNull(plan) || plan.steps.length === 0 ? null : new Plan(plan.steps.map(t => new PlanStep(t.text, Resources.planStepStatuses[t.status], t.activeText)));
  }

  public planTitle(plan: ReplyPlan): string {
    const title = plan.title;
    return Object.isNull(plan.text) || Object.isNull(title) || Resources.planHeading.test(plan.text) ? Resources.planTitle : title;
  }

  public planProgress(plan: ReplyPlan): string | null {
    if (plan.rejected)
      return Resources.planNotApproved;
    if (plan.steps.length === 0)
      return plan.approved ? Resources.planApproved : null;
    return Resources.formatPlanProgress(plan.completedCount, plan.steps.length);
  }

  public generatedImageOf(message: Message, detail: MessageDetail, rootPath: string | null): ViewedImage | null {
    if (this.hasStepStatus(detail, Resources.failedStepStatuses))
      return null;
    const reader = new WrittenImageReader();
    const payload = FormatterService.payloadOf(detail);
    const saved = payload?.[Resources.savedPathField];
    const savedPath = Object.isString(saved) ? saved : null;
    const stored = reader.storedPathOf(detail);
    if (!Object.isNull(stored))
      return ViewedImage.stored(message.chatId, message.id, stored, savedPath, ShownSize.ofPayload(detail.payload));
    const path = Object.isNull(rootPath) ? null : reader.generatedPathOf(detail, rootPath);
    if (!Object.isNull(path))
      return ViewedImage.written(message.chatId, message.id, path, this.isActive(message) ? detail.sequence : null, message.pictureSizeOf(path));
    const data = payload?.[Resources.imageDataField];
    const mediaType = payload?.[Resources.mediaTypeField];
    return Object.isString(data) && Object.isString(mediaType)
      ? ViewedImage.generated(message.chatId, message.id, detail.sequence, savedPath, mediaType, data) : null;
  }

  public clippedImageOf(message: Message, detail: MessageDetail, rootPath: string | null): ViewedImage | null {
    const image = detail.clips.some(t => t.segments().at(-1) === Resources.imageDataField) ? this.generatedImageOf(message, detail, rootPath) : null;
    return Object.isNull(image) || Object.isNull(image.data) ? null : image;
  }

  public missingImageOf(message: Message, detail: MessageDetail, rootPath: string | null): MissingImage | null {
    if (this.hasStepStatus(detail, Resources.failedStepStatuses))
      return new MissingImage(Resources.imageGenerationFailed, FormatterService.imageFailureOf(detail));
    return this.hasStepStatus(detail, Resources.endedStepStatuses) && Object.isNull(this.generatedImageOf(message, detail, rootPath))
      ? new MissingImage(Resources.imageNotShown) : null;
  }

  public activity(message: Message): readonly ActivityEntry[] {
    const segments = this.segments(message);
    const held = this.activityHeld.get(segments) ?? segments.flatMap(t => t.entries);
    this.activityHeld.set(segments, held);
    return held;
  }

  public activitySummary(entries: readonly ActivityEntry[], files: readonly FileChangeSummary[] | null = null, sent: readonly SentMessage[] = [],
    teammates: readonly Teammate[] = []): string {
    const counts: Record<StepCategory, number> = {
      [StepCategory.Command]: 0, [StepCategory.Edit]: 0, [StepCategory.Read]: 0, [StepCategory.Search]: 0, [StepCategory.Thought]: 0, [StepCategory.Other]: 0
    };
    const sequences = new Set(sent.map(t => t.sequence));
    for (const entry of entries.filter(t => t.detail.kind !== DetailKind.Text && !sequences.has(t.detail.sequence)))
      counts[this.categoryOf(entry.detail)] += 1;
    const parts: string[] = [];
    if (counts[StepCategory.Command] > 0)
      parts.push(Resources.formatCommandCount(counts[StepCategory.Command]));
    parts.push(...this.fileChangeParts((files ?? new FileChangeReader().editsIn(entries.map(t => t.detail))).map(t => t.kind)));
    if (counts[StepCategory.Read] > 0)
      parts.push(Resources.formatReadCount(counts[StepCategory.Read]));
    if (counts[StepCategory.Search] > 0)
      parts.push(Resources.formatSearchCount(counts[StepCategory.Search]));
    if (counts[StepCategory.Thought] > 0)
      parts.push(Resources.formatThoughtCount(counts[StepCategory.Thought]));
    if (counts[StepCategory.Other] > 0)
      parts.push(Resources.formatOtherStepCount(counts[StepCategory.Other], parts.length === 0));
    if (sent.length > 0)
      parts.push(Resources.formatSentPart(sent.length, SentMessage.recipientsOf(sent, teammates)));
    return Resources.formatActivitySummary(parts);
  }

  public fileChangeParts(kinds: readonly string[]): string[] {
    const added = kinds.filter(t => t === Resources.addedChangeKind).length;
    const moved = kinds.filter(t => t === Resources.movedChangeKind).length;
    const deleted = kinds.filter(t => t === Resources.deletedChangeKind).length;
    const edited = kinds.length - added - moved - deleted;
    const parts: string[] = [];
    if (added > 0)
      parts.push(Resources.formatAddCount(added));
    if (edited > 0)
      parts.push(Resources.formatEditCount(edited));
    if (moved > 0)
      parts.push(Resources.formatMoveCount(moved));
    if (deleted > 0)
      parts.push(Resources.formatDeleteCount(deleted));
    return parts;
  }

  public fileChangeLabel(kind: string): string {
    if (kind === Resources.addedChangeKind)
      return Resources.addedFileLabel;
    if (kind === Resources.movedChangeKind)
      return Resources.movedFileLabel;
    return kind === Resources.deletedChangeKind ? Resources.deletedFileLabel : Resources.editedFileLabel;
  }

  public callsOf(message: Message, entries: readonly ActivityEntry[], rootPath: string | null, isGrowing: boolean = false, isAsking: boolean = false,
    askers: ReadonlySet<string | null> | null = null, catalog?: ModelCatalog, asked: readonly PermissionPayload[] = [],
    clipped: ClippedContentService | null = null, roster: StepRoster = StepRoster.none): readonly ToolCall[] {
    const last = this.activity(message).at(-1)?.detail.sequence;
    const isActive = this.isActive(message);
    const isAwaiting = this.waitsOn(message, askers) && (askers?.has(null) ?? true);
    return entries.map(t => {
      const agent = this.subAgentOf(t.detail);
      if (!Object.isNull(agent))
        return this.subAgentCallOf(message, t, agent, rootPath, isAsking, askers, catalog, asked, clipped, roster);
      const isTracked = this.isTracked(t.detail);
      const isOpen = this.isOpen(t, last);
      const isLive = isGrowing && t.detail.sequence === last && t.detail.kind === DetailKind.Reasoning;
      return this.callOf(t, isActive && (isOpen || FormatterService.isDetached(t)), rootPath, !isActive && isTracked && isOpen, isLive, isAwaiting && isOpen,
        isAsking, asked, message.id, clipped, roster);
    });
  }

  public callOf(entry: ActivityEntry, isRunning: boolean, rootPath: string | null, isCutOff: boolean = false, isLive: boolean = false,
    isAwaiting: boolean = false, isAsking: boolean = false, asked: readonly PermissionPayload[] = [], messageId: string | null = null,
    clipped: ClippedContentService | null = null, roster: StepRoster = StepRoster.none): ToolCall {
    const detail = entry.detail;
    const clips = [detail, entry.result].flatMap(t => !Object.isNull(t) && t.isPartial ? [t.sequence] : []);
    const browser = BrowserStep.of(detail.payload);
    const isDenied = FormatterService.isDenied(detail) || (!Object.isNull(entry.result) && FormatterService.isDenied(entry.result)) || browser?.isDenied === true;
    const payload = FormatterService.payloadOf(detail);
    const shell = FormatterService.shellOf(payload);
    const ownInput = shell ?? FormatterService.legacyInputOf(detail);
    const input = this.isCut(entry, false) ? ToolCallInput.fromCode(FormatterService.withCutNote(ownInput?.text ?? null), ownInput?.language ?? null) : ownInput;
    const ownBody = Object.isNull(shell) ? this.bodyOf(entry) : FormatterService.shellOutputOf(payload, entry);
    const body = this.isCut(entry, true) ? FormatterService.withCutNote(ownBody) : ownBody;
    const exitCode = this.exitCodeOf(detail);
    const isFailed = detail.kind === DetailKind.Error || (!Object.isNull(entry.result) && this.isErrorResult(entry.result)) || this.isFailedStep(detail) || this.isErrorResult(detail);
    const isColored = !isFailed && body?.includes(Resources.terminalEscape) !== true;
    const outputLanguage = isColored ? FormatterService.outputLanguageOf(payload, Object.isNull(shell) ? ProtocolResources.readOutputLanguageField
      : ProtocolResources.shellOutputLanguageField) : null;
    const isOutputNumbered = Object.isNull(shell) && payload?.[ProtocolResources.readOutputNumberedField] === true;
    const isDeclined = this.stepStatusOf(detail) === Resources.declinedStepStatus;
    const status = isDenied ? ToolCallStatus.Denied : isFailed ? ToolCallStatus.Failed
      : isAwaiting ? isAsking ? ToolCallStatus.AwaitingAnswer : ToolCallStatus.AwaitingPermission
      : isRunning ? ToolCallStatus.Running : isCutOff || isDeclined ? ToolCallStatus.Cancelled : ToolCallStatus.Succeeded;
    const isAsked = [ToolCallStatus.Running, ToolCallStatus.AwaitingPermission, ToolCallStatus.AwaitingAnswer].includes(status)
      && asked.some(t => t.isCallOf(payload?.[ProtocolResources.servedToolField], payload?.[ProtocolResources.servedInputField]));
    const title = isLive ? this.latestThought(detail) : this.stepTitle(entry, rootPath, status, roster);
    const fallback = isLive ? Resources.thinkingLabel : Resources.stepLabel;
    const shown = String.isNullOrWhitespace(title) || this.categoryOf(detail) === StepCategory.Command ? title : FormatterService.shortPaths(title);
    return new ToolCall(String(detail.sequence), String.isNullOrWhitespace(shown) ? fallback : shown, FormatterService.kindOf(this.categoryOf(detail)),
      status, { ...(Object.isNull(input) ? {} : { input }),
        ...(clips.length > 0 ? { outputState: Object.isNull(messageId) || Object.isNull(clipped) ? ToolCallOutputState.Idle : clipped.outputStateOf(messageId, detail.sequence, clips.filter(t => t !== detail.sequence)) }
          : Object.isNull(body) ? { outputState: ToolCallOutputState.None } : { output: body }),
        ...(Object.isNull(outputLanguage) ? {} : { outputLanguage }), ...(isOutputNumbered ? { isOutputNumbered } : {}),
        ...(Object.isNull(exitCode) || exitCode === 0 ? {} : { error: detail.isNested ? Resources.formatNestedExitCode(exitCode) : Resources.formatExitCode(exitCode) }),
        ...(Object.isNull(browser) || Object.isNull(browser.storedPath ?? browser.pageUrl) ? {} : { hasOutputControl: true }),
        ...(isAsked ? { note: Resources.stepWaitingNote } : FormatterService.hasMoved(entry) ? { note: Resources.stepDetachedNote } : {}), ...(detail.isNested && this.isNoteAlone(detail) ? { showsState: false } : {}) });
  }

  public subAgentCallOf(message: Message, entry: ActivityEntry, agent: SubAgent, rootPath: string | null, isAsking: boolean = false,
    askers: ReadonlySet<string | null> | null = null, catalog?: ModelCatalog, asked: readonly PermissionPayload[] = [],
    clipped: ClippedContentService | null = null, roster: StepRoster = StepRoster.none): ToolCall {
    const detail = entry.detail;
    const entries = this.nestedEntriesOf(message, detail.sequence);
    const last = entries.at(-1)?.detail.sequence;
    const isAwaiting = agent.isRunning && this.waitsOn(message, askers) && (askers?.has(agent.description) ?? true);
    const children = entries.map(t => {
      const nested = this.subAgentOf(t.detail);
      if (!Object.isNull(nested))
        return this.subAgentCallOf(message, t, nested, rootPath, isAsking, askers, catalog, asked, clipped, roster);
      const isTracked = this.isTracked(t.detail);
      const isOpen = this.isOpen(t, last);
      return this.callOf(t, agent.isRunning && isOpen, rootPath, !agent.isRunning && isTracked && isOpen, false, isAwaiting && isOpen, isAsking, asked,
        message.id, clipped, roster);
    });
    const startedAt = new Date(Date.parse(detail.createdAt));
    const note = [FormatterService.hasMoved(entry) ? Resources.stepDetachedNote : null,
      Object.isNull(agent.mode) ? null : Resources.formatSubAgentModeNote(agent.mode, agent.cappedFrom)].filter(t => !Object.isNull(t)).join(Resources.titleSeparator);
    const output = [FormatterService.usageOf(agent, catalog), FormatterService.subAgentTextOf(agent, entry.result), this.isCut(entry, true) ? Resources.stepCutNote : null].filter(t => !Object.isNull(t)).join(Resources.paragraphSeparator);
    const clips = [detail, entry.result].flatMap(t => !Object.isNull(t) && t.isPartial ? [t.sequence] : []);
    return new ToolCall(String(detail.sequence), Resources.formatSubAgentTitle(agent.type, agent.description), ToolCallKind.Other, Resources.subAgentStatuses[agent.status], {
      startedAt,
      ...note.length === 0 ? {} : { note },
      ...agent.isRunning || Object.isNull(agent.durationMs) ? {} : { endedAt: new Date(startedAt.getTime() + agent.durationMs) },
      ...clips.length > 0 ? { outputState: Object.isNull(clipped) ? ToolCallOutputState.Idle : clipped.outputStateOf(message.id, detail.sequence, clips.filter(t => t !== detail.sequence)) }
        : output.length === 0 ? { outputState: ToolCallOutputState.None } : { output },
      ...output.length === 0 && Object.isNull(this.subAgentPlanOf(message, detail.sequence)) ? {} : { hasOutputControl: true },
      children
    });
  }

  public nestedEntriesOf(message: Message, parentSequence: number): readonly ActivityEntry[] {
    const entries: ActivityEntry[] = [];
    for (const detail of message.details)
      if (detail.parentSequence === parentSequence && detail.kind !== DetailKind.Plan && (detail.kind === DetailKind.SubAgent || !this.answerCall(detail, [], entries)))
        entries.push(new ActivityEntry(detail, null));
    return entries;
  }

  public screenshotOf(message: Message, sequence: number): ViewedImage | null {
    const step = FormatterService.browserStepOf(message, sequence);
    return Object.isNull(step) || Object.isNull(step.storedPath) ? null
      : ViewedImage.stored(message.chatId, message.id, step.storedPath, null, step.storedSize);
  }

  public pageOf(message: Message, sequence: number): string | null {
    return FormatterService.browserStepOf(message, sequence)?.pageUrl ?? null;
  }

  public sentOf(message: Message, entries: readonly ActivityEntry[]): readonly SentMessage[] {
    const sending = entries.filter(t => !Object.isNull(SentMessage.of(t)));
    const succeeded = new Set(this.callsOf(message, sending, null).filter(t => t.status === ToolCallStatus.Succeeded).map(t => t.id));
    return sending.flatMap(t => {
      const sent = succeeded.has(String(t.detail.sequence)) ? SentMessage.of(t) : null;
      return Object.isNull(sent) ? [] : [sent];
    });
  }

  public unsentOf(message: Message, entries: readonly ActivityEntry[], teammates: readonly Teammate[]): readonly SentMessage[] {
    const sending = entries.filter(t => !Object.isNull(SentMessage.of(t)));
    const failed = new Set(this.callsOf(message, sending, null).filter(t => FormatterService.unsentStatuses.has(t.status)).map(t => t.id));
    const sent = this.sentOf(message, entries);
    const roster = new StepRoster(teammates, message.teammateId);
    const unsent = sending.flatMap(t => {
      const given = failed.has(String(t.detail.sequence)) ? SentMessage.of(t) : null;
      return Object.isNull(given) || sent.some(u => u.redoes(given, roster)) ? [] : [given];
    });
    return unsent.filter((t, index) => unsent.findIndex(u => u.isSameAs(t)) === index);
  }

  public endsWithSent(message: Message, steps: readonly ActivityEntry[]): boolean {
    const last = this.activity(message).at(-1);
    if (Object.isUndefined(last) || this.sentOf(message, [last]).length === 0)
      return false;
    const { sequence } = last.detail;
    return !steps.some(t => t.detail.sequence > sequence || this.isUnderway(t, sequence));
  }

  public allowedWithoutAsking(message: Message): readonly string[] {
    const entries = this.activity(message);
    const calls = this.callsOf(message, entries, null);
    const steps = entries.flatMap((t, index) => {
      const step = BrowserStep.of(t.detail.payload);
      return !Object.isNull(step) && step.isAllowedWithoutAsking && calls[index]?.status === ToolCallStatus.Succeeded ? [step] : [];
    });
    let previousUrl: string | null = null;
    return steps.map(t => {
      const said = t.lineTitle(previousUrl);
      previousUrl = t.shownUrl;
      return said;
    });
  }

  public subAgentPlanOf(message: Message, sequence: number): Plan | null {
    const isRunning = message.details.some(t => t.sequence === sequence && this.subAgentOf(t)?.isRunning === true);
    return this.checklistOf(this.planAsShown(ReplyPlan.ofDetails(message.details, sequence), isRunning));
  }

  public backgroundAgentsOf(message: Message): readonly SubAgent[] {
    return message.details.flatMap(t => {
      const agent = this.subAgentOf(t);
      return agent?.isBackground === true ? [agent] : [];
    });
  }

  public backgroundEndOf(message: Message): number | null {
    const rows = message.details.filter(t => this.subAgentOf(t)?.isBackground === true);
    const agents = new Set(rows.map(t => t.sequence));
    const times = [...message.details.filter(t => !Object.isNull(t.parentSequence) && agents.has(t.parentSequence)).map(t => Date.parse(t.createdAt)),
      ...rows.flatMap(t => {
        const duration = this.subAgentOf(t)?.durationMs ?? null;
        return Object.isNull(duration) ? [] : [Date.parse(t.createdAt) + duration];
      })];
    return times.length === 0 ? null : Math.max(...times);
  }

  public subAgentOf(detail: MessageDetail): SubAgent | null {
    if (detail.kind !== DetailKind.SubAgent)
      return null;
    try {
      return SubAgent.fromJson(detail.payload);
    }
    catch {
      return null;
    }
  }

  public isStepRunning(message: Message, entry: ActivityEntry): boolean {
    return this.isActive(message) && this.isOpen(entry, this.newestOf(message)) && this.callOf(entry, true, null).status === ToolCallStatus.Running;
  }

  public stepOf(entry: ActivityEntry, rootPath: string | null, roster: StepRoster = StepRoster.none): ActivityStep {
    const detail = entry.detail;
    const category = this.categoryOf(detail);
    const agent = this.subAgentOf(detail);
    const status = Object.isNull(agent) ? this.callOf(entry, false, rootPath).status : Resources.subAgentStatuses[agent.status];
    const body = this.bodyOf(entry, true);
    return new ActivityStep(detail.sequence, this.stepTitle(entry, rootPath, status, roster), category, this.glyphOf(detail, category),
      this.isCut(entry, false) || this.isCut(entry, true) ? FormatterService.withCutNote(body) : body,
      status === ToolCallStatus.Failed, status === ToolCallStatus.Denied);
  }

  public latestStepOf(message: Message, entries: readonly ActivityEntry[], rootPath: string | null, isGrowing: boolean,
    roster: StepRoster = StepRoster.none): ActivityStep | null {
    const last = this.activity(message).at(-1)?.detail.sequence;
    const newest = entries.at(-1);
    const entry = newest?.detail.kind === DetailKind.Text ? newest : entries.findLast(t => this.isUnderway(t, last)) ?? newest;
    if (Object.isUndefined(entry))
      return null;
    const step = this.stepOf(entry, rootPath, roster);
    return this.callsOf(message, [entry], rootPath, isGrowing, false, null, undefined, [], null, roster).reduce((shown, t) => new ActivityStep(shown.sequence,
      t.title, shown.category, shown.glyph, shown.body, shown.isFailed, shown.isDenied, this.stepTitle(entry, rootPath, t.status, roster)), step);
  }

  public runningStepTitleOf(message: Message, rootPath: string | null, roster: StepRoster): string | null {
    const entry = this.activity(message).findLast(t => t.detail.kind !== DetailKind.Reasoning && this.isStepRunning(message, t));
    return Object.isUndefined(entry) ? null : this.stepTitle(entry, rootPath, ToolCallStatus.Running, roster);
  }

  public writtenLineOf(message: Message, rootPath: string | null): string | null {
    const written = this.segments(message).at(-1)?.detail ?? null;
    if (Object.isNull(written) || written.kind !== DetailKind.Text || ChatDetails.startsEmptyText(written.text.trim()))
      return null;
    return this.stepOf(new ActivityEntry(written, null), rootPath).title;
  }

  public stepTitle(entry: ActivityEntry, rootPath: string | null, status: ToolCallStatus, roster: StepRoster = StepRoster.none): string {
    const detail = entry.detail;
    const browser = BrowserStep.of(detail.payload);
    if (!Object.isNull(browser))
      return browser.title(Resources.browserStepPhases[status]);
    return PageCardComponent.stepTitleOf(detail.payload, detail.text, entry.result?.text ?? null, status === ToolCallStatus.Running, status === ToolCallStatus.Failed)
      ?? this.ownToolTitleOf(entry, status, roster) ?? this.title(detail, rootPath, status === ToolCallStatus.Running);
  }

  public bodyOf(entry: ActivityEntry, includeCommand: boolean = false): string | null {
    const payload = FormatterService.payloadOf(entry.detail);
    const shell = includeCommand ? FormatterService.shellOf(payload) : null;
    const own = shell?.code ?? (includeCommand && entry.detail.kind === DetailKind.Command ? entry.detail.text : this.body(entry.detail));
    const output = Object.isNull(shell) ? entry.result?.text ?? payload?.[ProtocolResources.outputField] : FormatterService.shellOutputOf(payload, entry);
    const result = Object.isString(output) && !String.isNullOrWhitespace(output) ? output : null;
    if (Object.isNull(own))
      return result;
    return Object.isNull(result) ? own : `${own}${Resources.lineSeparator}${result}`;
  }

  public toolName(detail: MessageDetail): string | null {
    const payload = FormatterService.payloadOf(detail);
    if (Object.isNull(payload))
      return null;
    const tool = payload[Resources.toolField];
    return Object.isString(tool) ? tool : null;
  }

  public isErrorResult(detail: MessageDetail): boolean {
    const payload = FormatterService.payloadOf(detail);
    return !Object.isNull(payload) && payload[Resources.isErrorField] === true;
  }

  public title(detail: MessageDetail, rootPath: string | null = null, isRunning: boolean = false): string {
    if (detail.kind === DetailKind.Reasoning)
      return FormatterService.plainOf(FormatterService.firstSentence(detail.text));
    const first = FormatterService.firstLineOf(detail.text);
    const line = this.toolTitleOf(detail, isRunning) ?? (this.isProse(detail) ? FormatterService.plainOf(first) : first);
    if (Object.isNull(rootPath) || String.isNullOrWhitespace(rootPath))
      return line;
    return line.split(rootPath).join(Resources.projectRootMarker);
  }

  public body(detail: MessageDetail): string | null {
    if (detail.kind === DetailKind.Reasoning) {
      const rest = detail.text.slice(FormatterService.firstSentence(detail.text).length).trimStart();
      return rest.length === 0 ? null : rest;
    }
    const index = detail.text.indexOf(Resources.lineSeparator);
    return index < 0 ? null : detail.text.slice(index + 1);
  }

  public modelLine(message: Message, kinds: readonly ProviderKind[], catalog?: ModelCatalog): string | null {
    const provenance = message.provenance;
    if (Object.isNull(provenance))
      return null;
    const observed = provenance.observed;
    const requested = provenance.requested;
    const kind = observed.kind ?? requested.kind;
    const fallback = kinds.find(t => t.id === kind)?.defaultModelName ?? null;
    const named = observed.model ?? requested.model;
    const model = observed.unavailableModel && !Object.isNull(requested.model)
      ? Resources.formatModelNotAvailable(fallback ?? Resources.providerDefaultModel, FormatterService.listedName(requested.model, catalog))
      : Object.isNull(named) ? fallback : FormatterService.listedName(named, catalog);
    const window = Object.isNull(requested.contextWindow) ? null : Resources.formatChosenWindow(ProviderContextWindows.nameOf(requested.contextWindow));
    const line = Resources.formatProvenance(null, model, observed.effort ?? requested.effort, window);
    return String.isNullOrWhitespace(line) ? null : line;
  }

  public authorDescription(message: Message, kinds: readonly ProviderKind[], catalog?: ModelCatalog): string | null {
    const kind = message.provenance?.observed.kind ?? message.provenance?.requested.kind;
    const provider = kinds.find(t => t.id === kind)?.displayName ?? null;
    const line = Resources.formatProvenance(provider, this.modelLine(message, kinds, catalog), null);
    return String.isNullOrWhitespace(line) ? null : line;
  }

  public liveOf(message: Message, followers: readonly Message[] = []): Message | null {
    return this.liveIn([message, ...followers]);
  }

  public liveIn(members: readonly Message[]): Message | null {
    return members.findLast(t => this.isActive(t) && !this.isWaitingForTurn(t) && this.segments(t).length > 0)
      ?? this.newestActiveIn(members);
  }

  public startedIn(members: readonly Message[]): number | null {
    return members.some(t => this.isActive(t) && !this.isWaitingForTurn(t))
      ? Math.min(...members.flatMap(t => Object.isNull(t.startedAt) ? [] : [Date.parse(t.startedAt)])) : null;
  }

  public askingIn(members: readonly Message[]): Message | null {
    return members.findLast(t => t.status === MessageStatus.AwaitingApproval) ?? null;
  }

  public newestActiveIn(members: readonly Message[]): Message | null {
    return members.findLast(t => this.isActive(t) && !this.isWaitingForTurn(t)) ?? members.findLast(t => this.isActive(t)) ?? null;
  }

  public activityLabel(message: Message, now: number, activity: ReplyActivity | null = null, followers: readonly Message[] = [],
    retry: ReplyRetryingPayload | null = null): string {
    const live = this.liveOf(message, followers);
    if (!Object.isNull(live) && this.isWaitingForTurn(live))
      return Resources.waitingForTurnLabel;
    if ([message, ...followers].every(t => Object.isNull(t.startedAt)))
      return Resources.didNotStartLabel;
    const members = [message, ...followers];
    const started = this.startedIn(members);
    const duration = Resources.formatDuration(Object.isNull(started) ? members.reduce((worked, t) => worked + FormatterService.workedOf(t, now), 0)
      : Math.max(0, now - started));
    if (Object.isNull(live))
      return Resources.formatWorkedFor(duration);
    if (activity === ReplyActivity.Stopping)
      return Resources.stoppingLabel;
    if (!Object.isNull(retry))
      return Resources.formatRetrying(retry.attempt, retry.maximum, retry.reason);
    if (activity === ReplyActivity.SavingCheckpoint)
      return Resources.formatSavingCheckpointFor(duration);
    if (activity === ReplyActivity.Compacting)
      return Resources.formatCompactingFor(duration);
    const isWaitingForFirst = live.status === MessageStatus.Running && this.segments(live).length === 0;
    return activity === ReplyActivity.Thinking || isWaitingForFirst ? Resources.formatThinkingFor(duration) : Resources.formatWorkingFor(duration);
  }

  public static isWholeThought(text: string, shown: string): boolean {
    return FormatterService.plainOf(text.trim()) === shown.trim();
  }

  public static endsMarksBy(text: string, end: number): boolean {
    return FormatterService.plainOf(text) === FormatterService.plainOf(text.slice(0, end)) + FormatterService.plainOf(text.slice(end));
  }

  public latestThought(detail: MessageDetail): string {
    const paragraph = detail.text.split(Resources.paragraphBreak).filter(t => !String.isNullOrWhitespace(t)).at(-1) ?? String.empty;
    return FormatterService.plainOf(FormatterService.firstSentence(paragraph.trimStart()));
  }

  private isCancellationNote(message: Message, detail: MessageDetail): boolean {
    return message.status === MessageStatus.Cancelled && detail.kind === DetailKind.Note && ProtocolResources.cancelledReplyNotes.includes(detail.text);
  }

  private planAsShown(plan: ReplyPlan | null, isActive: boolean): ReplyPlan | null {
    if (Object.isNull(plan) || isActive || !plan.steps.some(t => t.status === ReplyPlanStepStatus.InProgress))
      return plan;
    return new ReplyPlan(plan.steps.map(t => t.status === ReplyPlanStepStatus.InProgress ? new ReplyPlanStep(t.text, ReplyPlanStepStatus.Pending, null) : t),
      plan.explanation, plan.text, plan.rejected, plan.approved);
  }

  private isCut(entry: ActivityEntry, isOutput: boolean): boolean {
    const cuts = this.cutsOf(entry.detail);
    return isOutput ? cuts.output || (!Object.isNull(entry.result) && Object.values(this.cutsOf(entry.result)).includes(true)) : cuts.input;
  }

  private cutsOf(detail: MessageDetail): StepCuts {
    const held = this.cutsHeld.get(detail);
    if (!Object.isUndefined(held))
      return held;
    const fields = Object.entries(FormatterService.payloadOf(detail) ?? {});
    const isCutIn = (isOutput: boolean): boolean => fields.some(([key, value]) => Resources.stepOutputFields.includes(key) === isOutput && JsonDepth.isCut(value));
    const cuts = new StepCuts(isCutIn(false), isCutIn(true));
    this.cutsHeld.set(detail, cuts);
    return cuts;
  }

  private isProse(detail: MessageDetail): boolean {
    return (detail.kind === DetailKind.Note || detail.kind === DetailKind.Text) && Object.isNull(this.toolName(detail));
  }

  private glyphOf(detail: MessageDetail, category: StepCategory): string {
    if (category !== StepCategory.Other || !Object.isNull(this.toolName(detail)))
      return Resources.stepGlyphs[category];
    return Resources.detailGlyphs[detail.kind] ?? Resources.textGlyph;
  }

  private categoryOf(detail: MessageDetail): StepCategory {
    const tool = this.toolName(detail) ?? String.empty;
    if (detail.kind === DetailKind.Command || Resources.commandTools.includes(tool))
      return StepCategory.Command;
    if (detail.kind === DetailKind.FileChange)
      return StepCategory.Edit;
    const isAcp = Object.isString(FormatterService.payloadOf(detail)?.[Resources.acpToolCallIdField]);
    if ((isAcp ? Resources.acpReadKinds : Resources.readTools).includes(tool))
      return StepCategory.Read;
    if ((isAcp ? Resources.acpSearchKinds : Resources.searchTools).includes(tool))
      return StepCategory.Search;
    if (detail.kind === DetailKind.Reasoning)
      return StepCategory.Thought;
    return StepCategory.Other;
  }

  private exitCodeOf(detail: MessageDetail): number | null {
    const code = detail.kind === DetailKind.Command ? FormatterService.payloadOf(detail)?.[Resources.exitCodeField] : null;
    return Object.isNumber(code) ? code : null;
  }

  private isFailedStep(detail: MessageDetail): boolean {
    const exitCode = this.exitCodeOf(detail);
    const status = this.stepStatusOf(detail);
    return (!Object.isNull(exitCode) && exitCode !== 0) || (!Object.isNull(status) && Resources.failedStepStatuses.includes(status));
  }

  private isErrorOfMove(message: Message, detail: MessageDetail): boolean {
    if (detail.kind !== DetailKind.Error || message.status !== MessageStatus.Moved && !this.isActive(message))
      return false;
    return message.details.slice(message.details.indexOf(detail)).every(t => t.kind === DetailKind.Error || this.isWorkingTreeEvidence(t));
  }

  private segmentsOf(message: Message): readonly ReplySegment[] {
    const segments: ReplySegment[] = [];
    const activities: ActivityEntry[][] = [];
    let steps: ActivityEntry[] = [];
    const planText = this.planOf(message)?.text?.trim() ?? null;
    const closeActivity = (): void => {
      if (steps.length > 0) {
        segments.push(new ReplySegment(SegmentKind.Activity, null, steps));
        activities.push(steps);
      }
      steps = [];
    };
    for (const detail of message.details) {
      if (detail.isNested || this.isWorkingTreeEvidence(detail) || this.isWakeNote(detail) || this.isWakeReceivedNote(detail) || this.isResumeNote(detail) || this.isSustainNote(detail)
        || this.isCancellationNote(message, detail) || this.isErrorOfMove(message, detail)
        || (detail.kind === DetailKind.Text && (String.isNullOrWhitespace(detail.text) || detail.text.trim() === planText)))
        continue;
      if (this.isAnswer(detail) || this.isHandOffNote(detail) || this.isGeneratedImage(detail)) {
        closeActivity();
        segments.push(new ReplySegment(this.isAnswer(detail) || this.isHandOffNote(detail) ? SegmentKind.Text : SegmentKind.Image, detail, []));
        continue;
      }
      if (detail.kind === DetailKind.Plan) {
        if (!segments.some(t => t.kind === SegmentKind.Plan) && !Object.isNull(ReplyPlan.ofDetails([detail]))) {
          closeActivity();
          segments.push(new ReplySegment(SegmentKind.Plan, detail, []));
        }
        continue;
      }
      const previous = steps.at(-1);
      if (detail.kind !== DetailKind.SubAgent && this.answerCall(detail, activities, steps))
        continue;
      if (detail.kind === DetailKind.Reasoning && previous?.detail.kind === DetailKind.Reasoning) {
        const thought = previous.detail;
        steps[steps.length - 1] = new ActivityEntry(new MessageDetail(thought.sequence, thought.kind,
          `${thought.text}${Resources.paragraphSeparator}${detail.text}`, thought.payload, thought.createdAt), null);
        continue;
      }
      steps.push(new ActivityEntry(detail, null));
    }
    closeActivity();
    return segments;
  }

  private answerCall(detail: MessageDetail, activities: readonly ActivityEntry[][], steps: ActivityEntry[]): boolean {
    const id = Object.isNull(this.toolName(detail)) ? FormatterService.toolUseIdOf(detail) : null;
    if (Object.isNull(id))
      return false;
    for (let index = activities.length; index >= 0; index--) {
      const entries = activities[index] ?? steps;
      const answered = entries.findLastIndex(t => Object.isNull(t.result) && FormatterService.toolUseIdOf(t.detail) === id);
      const entry = entries[answered];
      if (!Object.isUndefined(entry)) {
        entries[answered] = new ActivityEntry(entry.detail, detail);
        return true;
      }
    }
    return false;
  }

  private isTracked(detail: MessageDetail): boolean {
    return !Object.isNull(this.stepStatusOf(detail)) || (!Object.isNull(FormatterService.toolUseIdOf(detail)) && !Object.isNull(this.toolName(detail)));
  }

  private ownToolTitleOf(entry: ActivityEntry, status: ToolCallStatus, roster: StepRoster): string | null {
    const words = Resources.toolStepWords.get(FormatterService.ownToolOf(entry.detail) ?? String.empty);
    if (Object.isUndefined(words))
      return null;
    const described = FormatterService.backgroundTitleOf(entry.detail);
    if (!Object.isNull(described))
      return this.wordsOf(Resources.backgroundStepWordsOf(described), entry, status);
    const title = this.wordsOf(words, entry, status);
    const sent = SentMessage.of(entry);
    const isSettled = status === ToolCallStatus.Failed || status === ToolCallStatus.Denied || this.hasEnded(entry);
    return Object.isNull(sent) ? title : Resources.formatSendStep(title, isSettled ? sent.names : sent.addressedIn(roster));
  }

  private wordsOf(words: ToolStepWords, entry: ActivityEntry, status: ToolCallStatus): string {
    if (status === ToolCallStatus.Failed || status === ToolCallStatus.Denied)
      return words.failed;
    if (this.isTracked(entry.detail) && !this.hasEnded(entry))
      return words.running;
    return status === ToolCallStatus.Succeeded ? words.done : status === ToolCallStatus.Cancelled ? words.failed : words.running;
  }

  private static backgroundTitleOf(detail: MessageDetail): string | null {
    if (FormatterService.ownToolOf(detail) !== Resources.backgroundStepTool)
      return null;
    const input = FormatterService.payloadOf(detail)?.[ProtocolResources.servedInputField];
    const title = !Object.isUndefined(input) && FormatterService.isJsonObject(input) ? input[ProtocolResources.descriptionField] : null;
    return Object.isString(title) && !String.isNullOrWhitespace(title) ? title.trim() : null;
  }

  private static ownToolOf(detail: MessageDetail): string | null {
    const payload = FormatterService.payloadOf(detail);
    const served = payload?.[ProtocolResources.servedToolField];
    const tool = payload?.[Resources.toolField];
    if (Object.isString(tool) && Resources.terminalStepTools.includes(tool))
      return null;
    if (Object.isString(served))
      return served;
    if (!Object.isString(tool))
      return null;
    const server = payload?.[Resources.mcpServerField];
    if (Object.isString(server))
      return server === ProtocolResources.mcpServerName ? tool : null;
    return Resources.ownToolPattern.exec(tool)?.[1] ?? null;
  }

  private newestOf(message: Message): number {
    const entries = this.activity(message);
    const held = this.newestHeld.get(entries) ?? Math.max(...entries.map(t => t.detail.sequence));
    this.newestHeld.set(entries, held);
    return held;
  }

  private isUnderway(entry: ActivityEntry, last: number | undefined): boolean {
    return this.subAgentOf(entry.detail)?.isRunning ?? this.isOpen(entry, last);
  }

  private isOpen(entry: ActivityEntry, last: number | undefined): boolean {
    return this.isTracked(entry.detail) ? !this.hasEnded(entry) : Object.isNull(entry.result) && entry.detail.sequence === last;
  }

  private hasEnded(entry: ActivityEntry): boolean {
    const status = this.stepStatusOf(entry.detail);
    return Object.isNull(status) ? !Object.isNull(entry.result) || Object.isString(FormatterService.payloadOf(entry.detail)?.[ProtocolResources.outputField])
      : Resources.endedStepStatuses.includes(status);
  }

  private hasStepStatus(detail: MessageDetail, statuses: readonly string[]): boolean {
    const status = this.stepStatusOf(detail);
    return !Object.isNull(status) && statuses.includes(status);
  }

  public static subAgentModel(agent: SubAgent, catalog: ModelCatalog | undefined): string | null {
    return Object.isNull(agent.model) ? null : FormatterService.listedName(agent.model, catalog);
  }

  private static imageFailureOf(detail: MessageDetail): string | null {
    const failure = FormatterService.payloadOf(detail)?.[Resources.failureField] ?? null;
    if (!FormatterService.isJsonObject(failure))
      return null;
    if (failure[Resources.failureTypeField] === Resources.usageLimitFailure)
      return Resources.imageLimitReached;
    const message = failure[Resources.failureMessageField];
    return Object.isString(message) && !String.isNullOrWhitespace(message) ? message.trim() : null;
  }

  private stepStatusOf(detail: MessageDetail): string | null {
    const status = FormatterService.payloadOf(detail)?.[Resources.commandStatusField];
    return Object.isString(status) ? status : null;
  }

  public static toolUseIdOf(detail: MessageDetail): string | null {
    const id = FormatterService.payloadOf(detail)?.[Resources.toolUseIdField];
    return Object.isString(id) ? id : null;
  }

  private static kindOf(category: StepCategory): ToolCallKind {
    switch (category) {
      case StepCategory.Command:
        return ToolCallKind.RunCommand;
      case StepCategory.Edit:
        return ToolCallKind.Edit;
      case StepCategory.Read:
        return ToolCallKind.Read;
      case StepCategory.Search:
        return ToolCallKind.Search;
      default:
        return ToolCallKind.Other;
    }
  }

  private static listedName(model: string, catalog: ModelCatalog | undefined): string {
    return ProviderModel.findIn(catalog?.models ?? [], model)?.displayName ?? ProviderModel.nameOf(model);
  }

  private static usageOf(agent: SubAgent, catalog: ModelCatalog | undefined): string | null {
    const parts = [FormatterService.subAgentModel(agent, catalog), Object.isNull(agent.toolUses) ? null : Resources.formatToolUseCount(agent.toolUses),
      Object.isNull(agent.tokens) ? null : Resources.formatTokenCount(agent.tokens.toLocaleString(Resources.usageNumberLocale))].filter(t => !Object.isNull(t));
    return parts.length === 0 ? null : parts.join(Resources.titleSeparator);
  }

  private static subAgentTextOf(agent: SubAgent, result: MessageDetail | null): string | null {
    const text = agent.isBackground || Object.isNull(result) ? agent.summary : result.text;
    return Object.isNull(text) || String.isNullOrWhitespace(text) ? null : text;
  }

  private static firstSentence(text: string): string {
    const line = FormatterService.firstLineOf(text);
    const end = Resources.sentenceEnd.exec(line);
    return Object.isNull(end) ? line : line.slice(0, end.index + end[0].length);
  }

  private static plainOf(text: string): string {
    const escaped = text.replace(Resources.markdownEscapePattern, t => String.fromCharCode(Resources.markdownEscapeBase + t.charCodeAt(1)));
    const codes: string[] = [];
    const held = escaped.replace(Resources.markdownCodeSpanPattern, t => {
      const code = t.replace(Resources.markdownCodeFencePattern, String.empty).replace(Resources.markdownCodeSpacePattern, Resources.markdownMarkedText);
      return Resources.formatHeldCode(codes.push(code.replace(Resources.markdownEscapedPattern, u => Resources.markdownEscapeMark + FormatterService.unescapedOf(u))) - 1);
    });
    return FormatterService.unmarkedOf(held).replace(Resources.markdownEscapedPattern, t => FormatterService.unescapedOf(t))
      .replace(Resources.markdownHeldCodePattern, (t, index: string) => codes[Number(index)] ?? t);
  }

  private static unmarkedOf(text: string): string {
    let unmarked = Resources.markdownLinkPatterns.reduce((t, u) => t.replace(u, Resources.markdownMarkedText), text);
    let last = String.empty;
    while (last !== unmarked) {
      last = unmarked;
      unmarked = Resources.markdownEmphasisPatterns.reduce((t, u) => t.replace(u, Resources.markdownMarkedText), unmarked);
    }
    return unmarked;
  }

  private static unescapedOf(escaped: string): string {
    return String.fromCharCode(escaped.charCodeAt(0) - Resources.markdownEscapeBase);
  }

  private toolTitleOf(detail: MessageDetail, isRunning: boolean): string | null {
    const payload = FormatterService.payloadOf(detail);
    const title = payload?.[Resources.titleField];
    const tool = this.toolName(detail);
    if (detail.kind === DetailKind.Command || !Object.isNull(tool) && Resources.commandTools.includes(tool)) {
      if (Object.isString(tool) && Resources.terminalStepTools.includes(tool) && Object.isString(title))
        return title;
      const command = payload?.[ProtocolResources.shellCommandField] ?? payload?.[ProtocolResources.commandField];
      const raw = Object.isString(command) ? Object.isString(title) && MessageDetail.repeatsCommand(title, command)
        : Object.isString(payload?.[Resources.acpToolCallIdField]) || title === FormatterService.firstLineOf(detail.text);
      if (Object.isString(title) && !String.isNullOrWhitespace(title) && !raw)
        return FormatterService.firstLineOf(title);
      return isRunning ? Resources.runningCommandLabel : Resources.endedCommandLabel;
    }
    if (Object.isNull(tool) && detail.kind !== DetailKind.FileChange)
      return null;
    if (Object.isString(title) && !String.isNullOrWhitespace(title))
      return title;
    return Object.isNull(tool) ? null : Resources.formatUsedTool(tool);
  }

  private static shortPaths(text: string): string {
    return text.split(" ").map(t => {
      const isAbsolute = t.startsWith("/") || /^[A-Za-z]:[\\/]/.test(t);
      const end = Math.max(t.lastIndexOf("/"), t.lastIndexOf("\\"));
      return isAbsolute && end >= 0 && end < t.length - 1 ? t.slice(end + 1) : t;
    }).join(" ");
  }

  private static firstLineOf(text: string): string {
    const index = text.indexOf(Resources.lineSeparator);
    return index < 0 ? text : text.slice(0, index);
  }

  private static browserStepOf(message: Message, sequence: number): BrowserStep | null {
    const detail = message.details.find(t => t.sequence === sequence);
    return Object.isUndefined(detail) ? null : BrowserStep.of(detail.payload);
  }

  private static isDetached(entry: ActivityEntry): boolean {
    return FormatterService.payloadOf(entry.result ?? entry.detail)?.[ProtocolResources.detachedField] === true;
  }

  private static hasMoved(entry: ActivityEntry): boolean {
    return Object.isBoolean(FormatterService.payloadOf(entry.result ?? entry.detail)?.[ProtocolResources.detachedField]);
  }

  private static isDenied(detail: MessageDetail): boolean {
    return FormatterService.payloadOf(detail)?.[Resources.deniedField] === true;
  }

  private static oldWakeEndOf(text: string): string | null {
    if (text.startsWith(ProtocolResources.wakeLostOpening))
      return ProtocolResources.wakeLostEnd;
    return text.startsWith(ProtocolResources.wakeChatDeletedOpening) ? ProtocolResources.wakeChatDeletedEnd : null;
  }

  private static oldLostTaskOf(text: string): string | null {
    if (text.startsWith(ProtocolResources.wakeCommandLostOpening))
      return ProtocolResources.wakeCommandTask;
    return text.startsWith(ProtocolResources.wakeSubAgentLostOpening) ? ProtocolResources.wakeSubAgentTask : null;
  }

  public static workedOf(message: Message, now: number): number {
    return Object.isNull(message.startedAt) ? 0 : (Object.isNull(message.endedAt) ? now : Date.parse(message.endedAt)) - Date.parse(message.startedAt);
  }

  private static withCutNote(text: string | null): string {
    return Object.isNull(text) ? Resources.stepCutNote : `${text}${Resources.lineSeparator}${Resources.stepCutNote}`;
  }

  private static legacyInputOf(detail: MessageDetail): ToolCallInput | null {
    if (detail.kind !== DetailKind.Command)
      return null;
    const first = FormatterService.firstLineOf(detail.text);
    return String.isNullOrWhitespace(first) ? null : ToolCallInput.fromCode(first, null);
  }

  private static shellOf(payload: JsonObject | null): ToolCallInput | null {
    const command = payload?.[ProtocolResources.shellCommandField];
    if (!Object.isString(command) || String.isNullOrWhitespace(command))
      return null;
    const language = payload?.[ProtocolResources.shellLanguageField];
    return ToolCallInput.fromCode(command, Object.isString(language) && !String.isNullOrWhitespace(language) ? language : null);
  }

  private static outputLanguageOf(payload: JsonObject | null, field: string): string | null {
    const language = payload?.[field];
    return Object.isString(language) && !String.isNullOrWhitespace(language) ? language : null;
  }

  private static shellOutputOf(payload: JsonObject | null, entry: ActivityEntry): string | null {
    const own = payload?.[ProtocolResources.shellOutputField] ?? payload?.[ProtocolResources.outputField];
    const output = Object.isString(own) ? own : entry.result?.text ?? null;
    return Object.isNull(output) || String.isNullOrWhitespace(output) ? null : output.replace(Resources.outerLineBreaksPattern, String.empty);
  }

  private static shownChangesNotes(message: Message, isTooLarge: boolean): readonly MessageDetail[] {
    return message.details.filter(t => {
      const payload = FormatterService.payloadOf(t);
      return !Object.isNull(payload) && payload[ProtocolResources.changesNoteField] === true && payload[ProtocolResources.repeatedNoteField] !== true
        && (payload[ProtocolResources.checkpointReasonField] === ProtocolResources.checkpointTooLargeReason) === isTooLarge;
    });
  }

  public static isMovable(detail: MessageDetail | undefined): boolean {
    return detail?.kind === DetailKind.Command && FormatterService.payloadOf(detail)?.[Resources.movableField] === true;
  }

  public static wakeDetailOf(message: Message): MessageDetail | null {
    const source = message.author === MessageAuthor.User ? ProtocolResources.chatWakeSource : ProtocolResources.wakeReceivedSource;
    return message.details.find(t => FormatterService.payloadOf(t)?.[Resources.sourceField] === source) ?? null;
  }

  private static payloadOf(detail: MessageDetail): JsonObject | null {
    return FormatterService.isJsonObject(detail.payload) ? detail.payload : null;
  }

  private static countOf(value: JsonValue | undefined): number {
    return Object.isNumber(value) ? value : 1;
  }

  private static isJsonObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }

  private static isMessageStatus(value: JsonValue | undefined): value is MessageStatus {
    return Object.values<JsonValue | undefined>(MessageStatus).includes(value);
  }

  public endedTaskOf(message: Message): WakeTask | null {
    const name = this.wakeTextOf(message, ProtocolResources.descriptionField) ?? this.wakeTextOf(message, ProtocolResources.commandField);
    if (Object.isNull(name) && Object.isNull(this.wakeTextOf(message, ProtocolResources.taskIdField)))
      return null;
    const kind = this.wakeTextOf(message, ProtocolResources.kindField) === ProtocolResources.wakeSubAgentTask
      ? ProtocolResources.wakeSubAgentTask : ProtocolResources.wakeCommandTask;
    return new WakeTask(kind, Object.isNull(name) ? null : FormatterService.firstLineOf(name.trim()), Resources.finishedTasksTitle, null);
  }

  public providerWakeOf(message: Message): WakeReceived | null {
    const task = this.endedTaskOf(message);
    return Object.isNull(task) || Object.isNull(task.name) ? null : new WakeReceived(null, [], null, task);
  }

  private wakeTextOf(message: Message, field: string): string | null {
    const payload = message.details.map(t => FormatterService.payloadOf(t)).find(t => !Object.isNull(t) && t[Resources.sourceField] === Resources.wakeSource);
    const text = payload?.[field];
    return Object.isString(text) && !String.isNullOrWhitespace(text) ? text : null;
  }

  public isFolderNotice(detail: MessageDetail): boolean {
    return this.isWorkingTreeEvidence(detail) && (detail.kind === DetailKind.FileChange && !this.isOwnFolderEvidence(detail)
      || !Object.isUndefined(FormatterService.payloadOf(detail)?.[Resources.foldersField]));
  }

  public isLineNote(detail: MessageDetail): boolean {
    return this.isWrittenNote(detail) && !this.isSustainNote(detail) || this.isWorkingTreeEvidence(detail) && !this.isOwnFolderEvidence(detail)
      && FormatterService.payloadOf(detail)?.[ProtocolResources.repeatedNoteField] !== true;
  }

  public static hasBody(call: ToolCall): boolean {
    const isErrorTitled = Resources.formatStepEnding(call.status, call.error).length > 0;
    return !Object.isNull(call.error) && !isErrorTitled || !Object.isNull(call.input) || !String.isNullOrWhitespace(call.output) || call.children.length > 0 || call.hasOutputControl
      || Object.isNull(call.output) && call.outputState !== ToolCallOutputState.None;
  }

  public isOwnFolderEvidence(detail: MessageDetail): boolean {
    return detail.kind === DetailKind.FileChange && this.isWorkingTreeEvidence(detail)
      && Object.isUndefined(FormatterService.payloadOf(detail)?.[ProtocolResources.scratchRootField]);
  }

  public foldOf(message: Message, segments: readonly ReplySegment[], steers: readonly Message[]): ReplyFold {
    const texts = segments.filter(t => t.detail?.kind === DetailKind.Text);
    const said = texts.filter(t => !ChatDetails.isEmptyText(t.requiredDetail.text.trim()));
    const steered = steers.filter(t => FormatterService.isPersonsSteer(t)).map(t => FormatterService.steeredAtOf(t))
      .flatMap(at => said.filter(t => Date.parse(t.requiredDetail.createdAt) > at).slice(0, 1));
    const given = said.filter(t => FormatterService.payloadOf(t.requiredDetail)?.[ProtocolResources.answersPersonField] === true);
    const answers = new Set([...steered, ...given, ...this.isActive(message) ? [] : said.slice(-1)].map(t => t.key));
    const isLastTextOnly = ChatDetails.lastTextOnly();

    return new ReplyFold(isLastTextOnly, new Set(isLastTextOnly ? texts.map(t => t.key).filter(t => !answers.has(t)) : []), answers);
  }
}
