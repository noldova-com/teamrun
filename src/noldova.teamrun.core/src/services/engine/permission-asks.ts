/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { ServiceException } from "@noldova/teamrun.services";
import { Approval, ApprovalDecideParams, ApprovalKind, ApprovalOutcome, type ApprovalQuestion, type ApprovalRefusal, ApprovalStatus, ErrorCode, Event, EventName, type Message,
  MessageSendParams,
  PermissionDetail, PermissionDetailKind, PermissionPayload, PermissionRisk, type ProviderMode, type QuestionAnswer } from "@noldova/teamrun.protocol";

import { ModeGatePath } from "../../enums/mode-gate-path.js";
import { PermissionAnswer } from "../../enums/permission-answer.js";
import { ReplyInProgressException } from "../../exceptions/reply-in-progress.exception.js";
import type { IApprovalsService } from "../../interfaces/i-approvals.service.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ActiveRun } from "../../models/active-run.js";
import { DecidedApproval } from "../../models/decided-approval.js";
import type { ModeGateVerdict } from "../../models/mode-gate-verdict.js";
import { PermissionAsk } from "../../models/permission-ask.js";
import { QueuedAnswer } from "../../models/queued-answer.js";
import { QuestionReply } from "../../models/question-reply.js";
import { ReplyMode } from "../../models/reply-mode.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { SendAsk } from "../../models/send-ask.js";
import type { TurnToolSession } from "../../models/turn-tool-session.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { ProviderKindRegistry } from "../provider-kinds/provider-kind-registry.js";
import { AnswerMark } from "./answer-mark.js";
import type { EngineServices } from "./engine-services.js";
import { ReplyRun } from "./reply-run.js";
import type { TurnState } from "./turn-state.js";

export class PermissionAsks {
  private readonly context: DatabaseContext;
  private readonly approvals: IApprovalsService;
  private readonly registry: ProviderKindRegistry;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly state: TurnState;
  private readonly answers: Map<string, QueuedAnswer[]> = new Map();
  private readonly toolModeOfAsync: IEngineCallbacks["toolModeOfAsync"];
  private readonly modeIn: IEngineCallbacks["modeIn"];
  private readonly requireMessageAsync: IEngineCallbacks["requireMessageAsync"];
  private readonly sendMessageAsync: IEngineCallbacks["sendMessageAsync"];
  private readonly sendWaitingAsync: IEngineCallbacks["sendWaitingAsync"];
  private readonly undoSendsAsync: IEngineCallbacks["undoSendsAsync"];
  private readonly keepUnsentAnswerAsync: IEngineCallbacks["keepUnsentAnswerAsync"];
  private readonly publishWaitingAsync: IEngineCallbacks["publishWaitingAsync"];
  private readonly settleSafelyAsync: IEngineCallbacks["settleSafelyAsync"];
  private readonly findGroup: IEngineCallbacks["findGroup"];
  private readonly isHeldAsync: IEngineCallbacks["isHeldAsync"];
  private readonly findOpenReplyAsync: IEngineCallbacks["findOpenReplyAsync"];
  private readonly beginSending: IEngineCallbacks["beginSending"];
  private readonly endSending: IEngineCallbacks["endSending"];
  private readonly track: IEngineCallbacks["track"];

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks) {
    this.context = services.context;
    this.approvals = services.approvals;
    this.registry = services.registry;
    this.events = services.events;
    this.log = services.log;
    this.state = state;
    this.toolModeOfAsync = callbacks.toolModeOfAsync;
    this.modeIn = callbacks.modeIn;
    this.requireMessageAsync = callbacks.requireMessageAsync;
    this.sendMessageAsync = callbacks.sendMessageAsync;
    this.sendWaitingAsync = callbacks.sendWaitingAsync;
    this.undoSendsAsync = callbacks.undoSendsAsync;
    this.keepUnsentAnswerAsync = callbacks.keepUnsentAnswerAsync;
    this.publishWaitingAsync = callbacks.publishWaitingAsync;
    this.settleSafelyAsync = callbacks.settleSafelyAsync;
    this.findGroup = callbacks.findGroup;
    this.isHeldAsync = callbacks.isHeldAsync;
    this.findOpenReplyAsync = callbacks.findOpenReplyAsync;
    this.beginSending = callbacks.beginSending;
    this.endSending = callbacks.endSending;
    this.track = callbacks.track;
  }

  public hasAnswers(chatId: string): boolean {
    const waiting = this.answers.get(chatId);
    return !Object.isUndefined(waiting) && !Object.isUndefined(this.nextAnswerOf(waiting));
  }

  public get answerChatIds(): readonly string[] {
    return [...this.answers.keys()];
  }

  public async decideAsync(asked: ApprovalDecideParams, planVersion: number): Promise<Approval> {
    const pending = await this.approvals.findAsync(asked.approvalId);
    const allows = pending?.status === ApprovalStatus.Pending && pending.kind !== ApprovalKind.Question
      && pending.options.some(t => t.id === asked.optionId && t.outcome === ApprovalOutcome.Approved);
    const reply = allows ? [...this.state.replyRuns.values()].find(t => t.messageId === pending.messageId) : undefined;
    if (!Object.isUndefined(reply) && !Object.isNullOrUndefined(pending))
      reply.notePlanDecision(pending, planVersion);
    const judgeAsync = async (): Promise<ModeGateVerdict | null> =>
      Object.isUndefined(reply) || Object.isNullOrUndefined(pending) ? null : await reply.decisionVerdictAsync(pending);
    let verdict = await judgeAsync();
    let saved = await this.saveDecisionAsync(asked, reply, verdict);
    while (Object.isNull(saved)) {
      verdict = await judgeAsync();
      saved = await this.saveDecisionAsync(asked, reply, verdict);
    }
    const { approval, queued } = saved;
    if (saved.isWithdrawn)
      return approval;
    while (PermissionAsks.hasMoved(reply, verdict))
      verdict = await judgeAsync();
    const reason = Object.isNull(verdict) || Object.isNull(verdict.refusal) ? null : verdict.refusalReason;
    const decided = !Object.isNull(reason) && approval.status === ApprovalStatus.Approved ? PermissionAsks.refusedOf(approval, reason) : approval;
    if (decided !== approval)
      await this.approvals.updateAsync(decided);
    this.events.publish(new Event(EventName.ApprovalUpdated, decided.toJson()));
    const run = this.state.runs.get(decided.messageId);
    const delivered = Object.isNull(reason) ? asked : PermissionAsks.denialOf(decided);
    if (Object.isNull(ReplyRun.replyToOf(decided)) && !Object.isUndefined(run) && run.hasDecision(decided.id)) {
      if (Object.isNull(delivered))
        run.withdraw(decided.id);
      else
        run.decide(delivered);
    }
    const stop = verdict?.refusal ?? null;
    if (!Object.isUndefined(reply) && !Object.isNull(stop) && verdict?.stops === true)
      reply.stopRefused(stop);
    if (!Object.isNull(queued)) {
      this.state.agentStops.ask(queued.approval.id);
      this.queueAnswer(queued);
      await this.sendAnswersAsync(queued.params.chatId);
    }
    return decided;
  }

  private async saveDecisionAsync(params: ApprovalDecideParams, reply: ReplyRun | undefined,
    verdict: ModeGateVerdict | null): Promise<DecidedApproval | null> {
    return await this.context.database.connection.runInTransactionAsync(async (transaction): Promise<DecidedApproval | null> => {
      const approval = await this.approvals.findAsync(params.approvalId, transaction);
      if (Object.isNull(approval))
        throw new ServiceException(ErrorCode.NotFound, Resources.formatApprovalNotFound(params.approvalId), [params.approvalId]);
      const refused = !Object.isNull(verdict) && !Object.isNull(verdict.refusal);
      const waits = approval.status === ApprovalStatus.Pending;
      if (refused && !(waits && this.state.runs.get(approval.messageId)?.hasDecision(approval.id) === true))
        return new DecidedApproval(waits ? PermissionAsks.refusedOf(approval, verdict.refusalReason) : approval, null, true);
      if (!waits)
        throw new ServiceException(ErrorCode.Conflict, Resources.formatApprovalNotPending(approval.id), [approval.id]);
      if (!approval.options.some(t => t.id === params.optionId))
        throw new ServiceException(ErrorCode.InvalidParams, Resources.formatUnknownDecisionOption(approval.id, params.optionId), [approval.id, params.optionId]);
      PermissionAsks.checkAnswers(approval, params);
      const replyTo = ReplyRun.replyToOf(approval);
      if (!Object.isNull(replyTo))
        return await this.decidePostedAsync(approval, params, replyTo, transaction);

      this.requireDecision(approval);
      if (PermissionAsks.hasMoved(reply, verdict))
        return null;
      const decision = refused ? PermissionAsks.refusedOf(approval, verdict.refusalReason)
        : approval.withDecision(params.optionId, new Date().toISOString(), PermissionAsks.keptAnswers(approval, params));
      await this.approvals.updateAsync(decision, transaction);
      return new DecidedApproval(decision, null);
    });
  }

  public async askPermissionAsync(session: string, module: string, ask: PermissionAsk, signal: AbortSignal): Promise<PermissionAnswer> {
    const turn = this.state.sessions.find(t => t.session.isSession(session));
    if (Object.isUndefined(turn)) {
      this.log?.write(Resources.formatPermissionWithoutTurn(module, ask.action));
      return PermissionAnswer.Denied;
    }
    const verdict = await turn.run.grantVerdictAsync(ModeGatePath.Grant);
    if (!Object.isNull(verdict.refusal)) {
      if (verdict.stops)
        turn.run.stopRefused(verdict.refusal);
      return PermissionAnswer.Denied;
    }
    const mode = await this.toolModeOfAsync(turn);
    if (signal.aborted || !this.state.sessions.includes(turn))
      return PermissionAnswer.Denied;
    if (turn.run.modeGeneration !== verdict.generation)
      return await this.askPermissionAsync(session, module, ask, signal);
    if (PermissionAsks.isRefusedReading(turn, mode, ask))
      return PermissionAnswer.Denied;
    const payload = PermissionPayload.fromJson(ask.payload);
    const reason = PermissionAsks.unrestrictedReasonOf(ask, payload);
    if (Object.isNull(mode) || !mode.unrestricted) {
      if (Object.isNull(reason))
        turn.run.noteModeAsk(ask);
      return await turn.run.onPermissionRequested(ask, signal);
    }
    if (Object.isNull(reason))
      return PermissionAnswer.AllowedOnce;
    const explained = new PermissionPayload(payload.module, payload.subject, payload.risk,
      [...payload.details, new PermissionDetail(Resources.unrestrictedAskReasonLabel, PermissionDetailKind.Text, reason)], payload.served);
    return await turn.run.onPermissionRequested(new PermissionAsk(ask.action, ask.title, explained.toJson(), ask.remembersInChat, ask.allowAlwaysLabel,
      ask.takeOverLabel, ask.id, ask.offersAllowOnce, ask.isSessionOwned), signal);
  }

  private static isRefusedReading(turn: TurnToolSession, mode: ProviderMode | null, ask: PermissionAsk): boolean {
    return mode?.readOnly === true && !ReplyRun.readsWith(ask.payload, turn.session.readTools());
  }

  public async requireRunAsync(origin: ReplyWork, chatId: string, signal: AbortSignal | undefined): Promise<ReplyRun> {
    const run = this.state.replyRuns.get(origin) ?? await this.startedRunOf(origin, PermissionAsks.endOf(origin, signal));
    if (Object.isUndefined(run))
      throw new ServiceException(ErrorCode.Unauthorized, Resources.sendNotAllowed, [chatId]);
    return run;
  }

  private static endOf(origin: ReplyWork, signal: AbortSignal | undefined): AbortSignal {
    return Object.isUndefined(signal) ? origin.run.signal : AbortSignal.any([signal, origin.run.signal]);
  }

  public async askSendAsync(run: ReplyRun, origin: ReplyWork, ask: SendAsk, text: string, signal: AbortSignal | undefined): Promise<string> {
    const ended = PermissionAsks.endOf(origin, signal);
    await run.requireSendAsync(ask.chatId);
    const mode = await this.toolModeOfAsync(this.openOf(run, origin));
    if (mode?.unrestricted === true)
      return ask.binding;
    const payload = new PermissionPayload(Resources.sendMessageModule, ask.chatId, PermissionRisk.Medium, [
      new PermissionDetail(Resources.sendChatLabel, PermissionDetailKind.Text, ask.chatTitle),
      new PermissionDetail(Resources.sendStartsLabel, PermissionDetailKind.Text, ask.starts),
      ...String.isNullOrEmpty(ask.responders) ? [] : [new PermissionDetail(Resources.sendRespondersLabel, PermissionDetailKind.Text, ask.responders)],
      new PermissionDetail(Resources.sendFolderLabel, PermissionDetailKind.Code, ask.folder),
      new PermissionDetail(Resources.sendMessageLabel, PermissionDetailKind.AgentText, text)
    ]);
    const asked = new PermissionAsk(Resources.sendMessageAction, ask.title, payload.toJson(), false);
    run.noteModeAsk(asked);
    if (await run.onPermissionRequested(asked, ended, mode?.readOnly === true)
      !== PermissionAnswer.AllowedOnce)
      throw new ServiceException(ErrorCode.Unauthorized, Resources.sendNotAllowed, [ask.chatId]);
    return ask.binding;
  }

  public async sendModeAsync(origin: ReplyWork, transaction?: SqlTransaction): Promise<JsonValue> {
    const run = this.state.replyRuns.get(origin);
    if (Object.isUndefined(run))
      return null;
    const mode = await this.toolModeOfAsync(this.openOf(run, origin), transaction);
    return [run.modeVersion, mode?.id ?? null];
  }

  private openOf(run: ReplyRun, origin: ReplyWork): ReplyMode {
    return this.state.sessions.find(t => t.run === run) ?? new ReplyMode(origin.message, this.modeIn(run.requested), run);
  }

  public answerOf(approval: Approval, reply: Message, edits: ReadonlyMap<string, string>): QueuedAnswer | null {
    const answers = approval.answers;
    const provenance = reply.provenance;
    const replyTo = ReplyRun.replyToOf(approval);
    if (Object.isNull(answers) || answers.length === 0 || Object.isNull(provenance) || Object.isNull(replyTo))
      return null;
    const replies = approval.questions.flatMap(question => answers.filter(t => t.questionId === question.id)
      .map(t => new QuestionReply(question.text, [...t.choices, ...Object.isNull(t.text) ? [] : [t.text]].join(Resources.listSeparator))));
    const adapter = this.registry.all().find(t => t.descriptor.id === provenance.requested.kind);
    const format = adapter?.formatQuestionReply?.bind(adapter);
    const prompt = Object.isUndefined(format) ? null : replies.map(t => format(replyTo, t.question, t.answer)).join(Resources.lineSeparator);
    const text = replies.map(t => Resources.formatQuestionReply(t.question, t.answer, edits)).join(Resources.transcriptSeparator);
    const params = new MessageSendParams(reply.chatId, text, null, null, [], [], reply.teammateId, null, false, [], false, true);
    return new QueuedAnswer(approval, replyTo, params, prompt);
  }

  public async withdrawUnsentAsync(transaction: SqlTransaction): Promise<readonly QueuedAnswer[]> {
    const withdrawn: QueuedAnswer[] = [];
    const edits = await this.context.instructionEdits.readTextsAsync(transaction);
    for (const approval of await this.approvals.listUnsentAnswersAsync(transaction)) {
      const queued = this.answerOf(approval, await this.requireMessageAsync(approval.messageId, transaction), edits);
      if (Object.isNull(queued))
        continue;
      const settled = PermissionAsks.withAnswerUnsent(approval, queued.replyTo, false);
      await this.approvals.updateAsync(settled, transaction);
      withdrawn.push(new QueuedAnswer(settled, queued.replyTo, queued.params, queued.prompt));
    }
    return withdrawn;
  }

  public get chatIds(): readonly string[] {
    return [...this.answers.keys()];
  }

  public queueAnswer(queued: QueuedAnswer): void {
    const chatId = queued.params.chatId;
    const waiting = this.answers.get(chatId) ?? [];
    waiting.push(queued);
    this.answers.set(chatId, waiting);
  }

  public async sendAnswersAsync(chatId: string): Promise<void> {
    const waiting = this.answers.get(chatId);
    if (this.state.closing || Object.isUndefined(waiting) || Object.isUndefined(this.nextAnswerOf(waiting)) || !this.beginSending(chatId))
      return;
    let open: Message | null;
    try {
      open = await this.findOpenReplyAsync(chatId);
      if (await this.isHeldAsync(chatId)) {
        this.endSending(chatId);
        return;
      }
    }
    catch (error) {
      this.endSending(chatId);
      throw error;
    }
    const next = this.nextAnswerOf(waiting);
    if (!Object.isNull(open) || this.state.closing || Object.isUndefined(next) || !Object.isNull(this.findGroup(chatId))) {
      this.endSending(chatId);
      return;
    }
    waiting.splice(waiting.indexOf(next), 1);
    if (waiting.length === 0)
      this.answers.delete(chatId);
    const mark = new AnswerMark(this.approvals, next.approval, PermissionAsks.withAnswerUnsent(next.approval, next.replyTo, false));
    this.track(chatId, this.sendAnswerAsync(chatId, next, mark).finally(() => this.endSending(chatId)).then(async () => {
      this.events.publish(new Event(EventName.ApprovalUpdated, mark.sent.toJson()));
      await this.sendAnswersAsync(chatId);
      await this.sendWaitingAsync(chatId);
    }, async (error: unknown) => {
      if (!(error instanceof ReplyInProgressException))
        this.log?.write(Resources.formatQuestionReplyNotSent(chatId, Resources.formatFailureKind(error)));
      if (error instanceof ServiceException && !(error instanceof ReplyInProgressException))
        await this.settleSafelyAsync(chatId, () => this.keepRefusedAsync(next, mark, error.message));
      await this.sendAnswersAsync(chatId);
      await this.sendWaitingAsync(chatId);
    }));
  }

  private async sendAnswerAsync(chatId: string, next: QueuedAnswer, mark: AnswerMark): Promise<void> {
    try {
      await this.sendMessageAsync(next.params, next.prompt, null, undefined, null, false, null, null, null, mark);
    }
    catch (error) {
      if (error instanceof ReplyInProgressException) {
        const waiting = this.answers.get(chatId) ?? [];
        waiting.unshift(next);
        this.answers.set(chatId, waiting);
      }
      throw error;
    }
  }

  private async keepRefusedAsync(refused: QueuedAnswer, mark: AnswerMark, failure: string): Promise<void> {
    await this.context.database.connection.runInTransactionAsync(async transaction => {
      await this.undoSendsAsync(refused.params.chatId, transaction);
      await mark.storeAsync(transaction);
      await this.keepUnsentAnswerAsync(refused.params, failure, transaction);
    });
    this.events.publish(new Event(EventName.ApprovalUpdated, mark.sent.toJson()));
    await this.publishWaitingAsync(refused.params.chatId);
  }

  private nextAnswerOf(waiting: readonly QueuedAnswer[]): QueuedAnswer | undefined {
    return waiting.find(t => this.state.agentStops.lets(t.approval.id));
  }

  private async startedRunOf(origin: ReplyWork, signal: AbortSignal): Promise<ReplyRun | undefined> {
    if (signal.aborted)
      return undefined;
    const started = Promise.withResolvers<void>();
    const resume = (): void => started.resolve();
    const waits = this.state.runWaits.get(origin) ?? new Set<() => void>();
    this.state.runWaits.set(origin, waits.add(resume));
    signal.addEventListener(Resources.abortEvent, resume, { once: true });
    await started.promise;
    signal.removeEventListener(Resources.abortEvent, resume);
    waits.delete(resume);
    if (waits.size === 0)
      this.state.runWaits.delete(origin);
    return signal.aborted ? undefined : this.state.replyRuns.get(origin);
  }

  private requireDecision(approval: Approval): ActiveRun {
    const run = this.state.runs.get(approval.messageId);
    if (Object.isUndefined(run) || !run.hasDecision(approval.id))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatMessageNotOpen(approval.messageId), [approval.messageId]);
    return run;
  }

  private async decidePostedAsync(approval: Approval, params: ApprovalDecideParams, replyTo: string,
    transaction: SqlTransaction): Promise<DecidedApproval> {
    const reply = await this.requireMessageAsync(approval.messageId, transaction);
    const answered = approval.withDecision(params.optionId, new Date().toISOString(), PermissionAsks.keptAnswers(approval, params));
    const queued = this.answerOf(PermissionAsks.withAnswerUnsent(answered, replyTo, true), reply,
      await this.context.instructionEdits.readTextsAsync(transaction));
    const decided = Object.isNull(queued) ? answered : queued.approval;
    await this.approvals.updateAsync(decided, transaction);
    return new DecidedApproval(decided, queued);
  }

  private static unrestrictedReasonOf(ask: PermissionAsk, payload: PermissionPayload): string | null {
    if (ask.remembersInChat)
      return Resources.unrestrictedAskForChat;
    if (!ask.offersAllowOnce)
      return Resources.unrestrictedAskLasting;
    if (payload.risk === PermissionRisk.High && !Object.isNull(ask.takeOverLabel))
      return Resources.unrestrictedAskTakeOver;
    return payload.risk === PermissionRisk.High && !ask.isSessionOwned ? Resources.unrestrictedAskOutsideSession : null;
  }

  private static withAnswerUnsent(approval: Approval, replyTo: string, isUnsent: boolean): Approval {
    return new Approval(approval.id, approval.messageId, approval.kind, approval.nativeKind, approval.summary,
      { [Resources.replyToField]: replyTo, ...isUnsent ? { [Resources.answerUnsentField]: true } : {} }, approval.options, approval.status, approval.decision,
      approval.createdAt, approval.decidedAt, approval.questions, approval.answers);
  }

  private static hasMoved(reply: ReplyRun | undefined, verdict: ModeGateVerdict | null): boolean {
    return !Object.isUndefined(reply) && !Object.isNull(verdict) && Object.isNull(verdict.refusal) && reply.modeGeneration !== verdict.generation;
  }

  private static refusedOf(approval: Approval, reason: ApprovalRefusal): Approval {
    const denial = PermissionAsks.denialOf(approval);
    return approval.withRefusal(denial?.optionId ?? null, new Date().toISOString(), reason);
  }

  private static denialOf(approval: Approval): ApprovalDecideParams | null {
    const denial = approval.options.find(t => t.outcome === ApprovalOutcome.Denied);
    return Object.isUndefined(denial) ? null : new ApprovalDecideParams(approval.id, denial.id);
  }

  private static keptAnswers(approval: Approval, params: ApprovalDecideParams): QuestionAnswer[] | null {
    return params.answers?.filter(t => approval.questions.some(u => u.id === t.questionId && !u.secret)) ?? null;
  }

  private static checkAnswers(approval: Approval, params: ApprovalDecideParams): void {
    const answering = approval.kind === ApprovalKind.Question && params.optionId === Resources.answerOptionId;
    if (Object.isNull(params.answers) ? answering : !answering || !PermissionAsks.fitsQuestions(approval.questions, params.answers))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.formatAnswersMismatch(approval.id), [approval.id]);
  }

  private static fitsQuestions(questions: readonly ApprovalQuestion[], answers: readonly QuestionAnswer[]): boolean {
    return answers.length > 0 && new Set(answers.map(t => t.questionId)).size === answers.length && answers.every(t => {
      const question = questions.find(u => u.id === t.questionId);
      return !Object.isUndefined(question) && t.choices.every(u => question.options.some(v => v.label === u))
        && (question.multiple || t.choices.length <= 1) && (question.other || Object.isNull(t.text));
    });
  }
}
