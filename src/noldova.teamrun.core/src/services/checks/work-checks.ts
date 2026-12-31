/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";

import "@noldova/context.core";
import {
  ChatIdParams, CheckCandidate, CheckedPoint, CheckedRunState, DetailKind, ErrorCode, Event, EventName, type Message, MessageIdParams, MessageSendParams,
  type Teammate, WorkCheck, type WorkCheckAcceptParams, WorkCheckChanges, WorkCheckOptions, type WorkCheckSendBackParams, WorkChecksPayload,
  type WorkCheckStartParams, WorkCheckState
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CheckerReach } from "../../enums/checker-reach.js";
import { PrivateStandingState } from "../../enums/private-standing-state.js";
import { WorkCheckException } from "../../exceptions/work-check.exception.js";
import type { ICommandStarter } from "../../interfaces/i-command-starter.js";
import type { IEngineCallbacks } from "../../interfaces/i-engine-callbacks.js";
import type { IPlanUsageService } from "../../interfaces/i-plan-usage.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { AnswerLimit } from "../../models/answer-limit.js";
import type { CheckCommands } from "../../models/check-commands.js";
import { CheckerFault } from "../../models/checker-fault.js";
import type { CheckerReading } from "../../models/checker-reading.js";
import { KeptCheck } from "../../models/kept-check.js";
import { PossibleChecker } from "../../models/possible-checker.js";
import type { PrivateStanding } from "../../models/private-standing.js";
import { RunningCheck } from "../../models/running-check.js";
import type { WorkChange } from "../../models/work-change.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import { AbortableWait } from "../engine/abortable-wait.js";
import type { EngineServices } from "../engine/engine-services.js";
import type { TurnState } from "../engine/turn-state.js";
import { AuthorRound } from "./author-round.js";
import { CheckCommandReader } from "./check-command.reader.js";
import { CheckQuestions } from "./check-questions.js";
import { CheckRunner } from "./check-runner.js";
import { CheckerSession } from "./checker-session.js";
import { FileMarks } from "./file-marks.js";
import type { PrivateFolders } from "./private-folders.js";
import { WorkChangeReader } from "./work-change.reader.js";
import { WorkCheckStore } from "./work-check-store.js";

export class WorkChecks {
  private readonly services: EngineServices;
  private readonly state: TurnState;
  private readonly callbacks: IEngineCallbacks;
  private readonly privates: PrivateFolders;
  private readonly starter: ICommandStarter | null;
  private readonly timer: ITimer;
  private readonly planUsage: IPlanUsageService | null;
  private readonly store: WorkCheckStore;
  private readonly running: Map<string, RunningCheck> = new Map();
  private readonly changing: Map<string, Promise<void>> = new Map();
  private readonly rewinding: string[] = [];
  private publishing: Promise<void> = Promise.resolve();

  public constructor(services: EngineServices, state: TurnState, callbacks: IEngineCallbacks, privates: PrivateFolders, starter: ICommandStarter | null,
    timer: ITimer, planUsage: IPlanUsageService | null) {
    this.services = services;
    this.state = state;
    this.callbacks = callbacks;
    this.privates = privates;
    this.starter = starter;
    this.timer = timer;
    this.planUsage = planUsage;
    this.store = new WorkCheckStore(services.context, callbacks);
  }

  public async listAsync({ chatId }: ChatIdParams): Promise<WorkChecksPayload> {
    const checks: WorkCheck[] = [];
    for (const row of await this.store.listAsync(chatId))
      checks.push((await this.settledAsync(row)).check);
    const { path } = await this.callbacks.requireWorkFolderAsync(await this.callbacks.requireChatAsync(chatId), false);
    return new WorkChecksPayload(chatId, checks, (await this.privates.standingOfAsync(path)).state !== PrivateStandingState.Private);
  }

  public async readAsync({ messageId }: MessageIdParams): Promise<WorkCheckOptions> {
    const reply = await this.callbacks.requireMessageAsync(messageId);
    const folder = await this.callbacks.requireWorkFolderAsync(await this.callbacks.requireChatAsync(reply.chatId), false);
    const standing = await this.privates.standingOfAsync(folder.path);
    const refusal = await this.refusalOfAsync(reply, standing);
    if (!Object.isNull(refusal))
      return new WorkCheckOptions(messageId, refusal, [], [], String.empty, false, standing.gone);
    const possible = await this.possibleAsync(reply);
    const candidates = possible.filter(t => t.reach !== CheckerReach.None).map(t => t.candidate);
    if (candidates.length === 0) {
      const nobody = possible.length === 0 ? Resources.workCheckNobodyElse : Resources.workCheckNobody;
      return new WorkCheckOptions(messageId, nobody, [], [], String.empty, false, standing.gone);
    }
    const commands = await CheckCommandReader.readAsync(folder.path);
    return new WorkCheckOptions(messageId, null, candidates, commands.all, commands.key,
      commands.all.length > 0 && await this.store.trustsAsync(folder.path, commands.key));
  }

  public async readChangesAsync({ messageId }: MessageIdParams): Promise<WorkCheckChanges> {
    return this.changesOfAsync(await this.settledAsync(await this.requireKeptAsync(messageId)));
  }

  public startAsync(params: WorkCheckStartParams): Promise<WorkCheck> {
    return this.inTurnAsync(params.messageId, () => this.startInTurnAsync(params));
  }

  public async stopAsync({ messageId }: MessageIdParams): Promise<void> {
    await this.running.get(messageId)?.stopAsync();
  }

  public async stopChatAsync(chatId: string): Promise<void> {
    await Promise.all([...this.running.values()].filter(t => t.check.chatId === chatId).map(t => t.stopAsync()));
  }

  public async stopAllAsync(): Promise<void> {
    await Promise.all([...this.running.values()].map(t => t.stopAsync()));
    await this.publishing;
  }

  public acceptAsync({ messageId, at, seenKey }: WorkCheckAcceptParams): Promise<WorkCheckChanges | null> {
    return this.inTurnAsync(messageId, async () => {
      const kept = await this.requireEndedAsync(messageId, at);
      if (![WorkCheckState.Done, WorkCheckState.Accepted].includes(kept.check.state))
        throw new ServiceException(ErrorCode.Conflict, Resources.workCheckUnfinished, [messageId]);
      const changes = await this.changesOfAsync(kept);
      if (!changes.isEmpty && changes.filesKey !== seenKey)
        return changes;
      await this.store.saveAsync(kept.withCheck(kept.check.with({ state: WorkCheckState.Accepted })));
      this.publish(kept.check.chatId);
      return null;
    });
  }

  public sendBackAsync({ messageId, at, text }: WorkCheckSendBackParams): Promise<void> {
    return this.inTurnAsync(messageId, async () => {
      const { check, open } = await this.requireEndedAsync(messageId, at);
      const { chatId, teammateId } = await this.callbacks.requireMessageAsync(messageId);
      const failed = check.runs.filter(t => t.state === CheckedRunState.Failed).map(t => `${t.text}${Resources.lineSeparator}${t.output}`);
      await this.callbacks.sendMessageAsync(new MessageSendParams(chatId, CheckQuestions.sentBack(text, open, failed), null, null, [], [], teammateId, null,
        false, [], false, true), null, null, undefined);
      await this.store.deleteAsync(check);
      this.publish(chatId);
    });
  }

  public async rewindAsync<T>(chatId: string, runAsync: (stopAsync: () => Promise<void>) => Promise<T>): Promise<T> {
    this.rewinding.push(chatId);
    try {
      return await runAsync(async () => {
        await Promise.all(this.changing.values());
        await this.stopChatAsync(chatId);
      });
    }
    finally {
      this.rewinding.splice(this.rewinding.indexOf(chatId), 1);
    }
  }

  private async startInTurnAsync(params: WorkCheckStartParams): Promise<WorkCheck> {
    if (this.running.has(params.messageId))
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckRuns, [params.messageId]);
    const reply = await this.callbacks.requireMessageAsync(params.messageId);
    this.requireNoRewind(reply.chatId, reply.id);
    const folder = await this.callbacks.requireWorkFolderAsync(await this.callbacks.requireChatAsync(reply.chatId), true);
    const refusal = await this.refusalOfAsync(reply, await this.privates.standingOfAsync(folder.path));
    if (!Object.isNull(refusal))
      throw new ServiceException(ErrorCode.Conflict, refusal, [reply.id]);
    const chosen = (await this.possibleAsync(reply)).find(t => t.candidate.teammateId === params.checker.teammateId);
    if (Object.isUndefined(chosen))
      throw new ServiceException(ErrorCode.Unavailable, Resources.workCheckNoChecker, [params.checker.teammateId]);
    const checker = chosen.candidate;
    if (!checker.answersAs(params.checker))
      throw new ServiceException(ErrorCode.Conflict, Resources.formatWorkCheckAnswersElse(checker.name), [checker.teammateId]);
    if (chosen.reach === CheckerReach.None)
      throw new ServiceException(ErrorCode.Unavailable, Resources.formatWorkCheckNotKept(checker.provider), [checker.teammateId]);
    const commands = await CheckCommandReader.readAsync(folder.path);
    if (params.runsCommands && commands.key !== params.commandsKey)
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckCommandsOutdated, [reply.id]);
    const isRun = params.runsCommands && commands.all.length > 0;
    await this.requireNewAsync(reply.id);
    const check = new WorkCheck(reply.chatId, reply.id, checker.teammateId, checker.name, checker.provider, this.callbacks.nameOf(reply),
      WorkCheckState.Running, new Date().toISOString(), Resources.workCheckReads);
    const running = this.begin(check, checker);
    try {
      if (isRun)
        await this.store.trustAsync(folder.path, commands.key);
      await this.store.saveAsync(new KeptCheck(check, folder.path));
    }
    catch (error) {
      this.end(running);
      throw error;
    }
    void this.followAsync(running, reply, folder, isRun ? commands : null);
    this.publish(reply.chatId);
    return check;
  }

  private async inTurnAsync<T>(messageId: string, runAsync: () => Promise<T>): Promise<T> {
    const running = (this.changing.get(messageId) ?? Promise.resolve()).then(runAsync);
    const ended = running.then(() => undefined, () => undefined);
    this.changing.set(messageId, ended);
    try {
      return await running;
    }
    finally {
      if (this.changing.get(messageId) === ended)
        this.changing.delete(messageId);
    }
  }

  private requireNoRewind(chatId: string, messageId: string): void {
    if (this.rewinding.includes(chatId))
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckRewinds, [messageId]);
  }

  private begin(check: WorkCheck, checker: CheckCandidate): RunningCheck {
    this.requireNoRewind(check.chatId, check.messageId);
    if (this.isHeld)
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckHeld, [check.messageId]);
    const running = new RunningCheck(check, checker);
    this.running.set(check.messageId, running);
    return running;
  }

  private async followAsync(running: RunningCheck, reply: Message, folder: WorkFolder, commands: CheckCommands | null): Promise<void> {
    const kept = await this.runAsync(running, reply, folder, commands).catch((error: unknown) => new KeptCheck(running.check.with({
      state: this.isEnded(running) ? WorkCheckState.Stopped : WorkCheckState.Failed, at: new Date().toISOString(), runs: [],
      step: this.endingOf(running, error)
    }), folder.path));
    try {
      await this.store.saveAsync(kept);
    }
    catch (error) {
      this.services.log?.write(Resources.formatWorkCheckNotSaved(Resources.formatFailureKind(error)));
    }
    this.end(running);
    this.publish(reply.chatId);
  }

  private end(running: RunningCheck): void {
    this.running.delete(running.check.messageId);
    running.end();
  }

  private isEnded({ signal }: RunningCheck): boolean {
    return signal.aborted || this.state.closing;
  }

  private endingOf(running: RunningCheck, error: unknown): string {
    if (this.isEnded(running))
      return this.state.closing ? Resources.workCheckClosed : Resources.workCheckStopped;
    if (error instanceof WorkCheckException || error instanceof ServiceException)
      return error.message;
    this.services.log?.write(Resources.formatWorkCheckFailed(Resources.formatFailureKind(error)));
    return Resources.workCheckFailed;
  }

  private async runAsync(running: RunningCheck, reply: Message, folder: WorkFolder, commands: CheckCommands | null): Promise<KeptCheck> {
    const { checkpoints, messages } = this.services;
    const checkpoint = await messages.findCheckpointAsync(reply.id);
    if (Object.isNull(checkpoints) || Object.isNull(checkpoint))
      throw new WorkCheckException(Resources.workCheckFilesNotKept);
    const reader = new WorkChangeReader(checkpoints);
    let change = await reader.readAsync(folder, checkpoint, [reply], running.signal);
    if (change.changes.length === 0 && change.left.length === 0)
      throw new WorkCheckException(Resources.workCheckNoChange);
    if (change.changes.every(t => change.left.includes(t.path)))
      throw new WorkCheckException(Resources.workCheckNothingShown);
    this.showChange(running, change);

    const session = new CheckerSession(this.services, this.callbacks, this.planUsage, running, folder.path,
      () => this.requireOpenAsync(folder.path, running.signal));
    const wishes = await Promise.all([reply.inReplyTo].filter(t => t !== null).map(t => messages.findAsync(t)));
    let reading = await session.askAsync(CheckQuestions.reading(change, WorkChecks.textOf(wishes), WorkChecks.textOf([reply])));
    const found = reading.faults.map((t, i) => new CheckerFault(i + 1, t.file, t.line, t.text));
    let open: readonly CheckerFault[] = found;
    this.show(running, { what: reading.what, why: reading.why, found: found.length });
    if (found.length > 0) {
      const { writer } = running.check;
      this.show(running, { step: Resources.formatWorkCheckAuthorLooks(found.length, writer) });
      const before = change.marks;
      const answers = await new AuthorRound(this.callbacks, this.timer, running, reply).askAsync(found);
      change = await reader.readAsync(folder, checkpoint, [reply, ...answers], running.signal);
      this.showChange(running, change);
      this.show(running, { step: Resources.workCheckLooksAgain });
      const text = WorkChecks.textOf(answers);
      const told = WorkChecks.isSame(before, change.marks) ? `${text}${Resources.workCheckPartSeparator}${Resources.workCheckNoFileChanged}` : text;
      reading = await session.askAsync(CheckQuestions.confirming(writer, found, told, change));
      open = WorkChecks.openOf(found, reading, text);
      this.show(running, { found: found.length + open.filter(t => t.number > found.length).length });
    }
    this.show(running, {
      step: Resources.workCheckHasRead, what: reading.what, why: reading.why, unsure: reading.unsure,
      points: open.map(t => new CheckedPoint(t.text, t.reply, String.isNullOrEmpty(t.file) ? null : t.file, t.line))
    });
    const run = await new CheckRunner(this.starter, this.timer).runAsync(folder.path, [...change.marks.keys()], commands, running.signal, t => {
      this.show(running, { runs: [t] });
      return Promise.resolve();
    });
    running.signal.throwIfAborted();
    return new KeptCheck(running.check.with({ state: WorkCheckState.Done, at: new Date().toISOString(), step: String.empty, runs: [run] }), folder.path,
      change.marks, open);
  }

  private async refusalOfAsync(reply: Message, standing: PrivateStanding): Promise<string | null> {
    if (this.isHeld)
      return Resources.workCheckHeld;
    if (Object.isNull(reply.endedAt))
      return Resources.workCheckReplyRuns;
    if (standing.state !== PrivateStandingState.Open)
      return Resources.formatWorkCheckPrivate(standing);
    return Object.isNull(this.services.checkpoints) || Object.isNull(await this.services.messages.findCheckpointAsync(reply.id))
      ? Resources.workCheckFilesNotKept : null;
  }

  private async requireOpenAsync(folder: string, signal: AbortSignal): Promise<void> {
    const looking = this.privates.standingOfAsync(folder, signal);
    await AbortableWait.untilAsync(looking, signal);
    signal.throwIfAborted();
    const standing = await looking;
    if (standing.state !== PrivateStandingState.Open)
      throw new WorkCheckException(Resources.formatWorkCheckPrivate(standing));
  }

  private get isHeld(): boolean {
    return this.state.closing || this.state.agentStops.isStopped;
  }

  private async requireNewAsync(messageId: string): Promise<void> {
    const kept = await this.store.findAsync(messageId);
    if (Object.isNull(kept) || ![WorkCheckState.Done, WorkCheckState.Accepted].includes(kept.check.state))
      return;
    if ((await FileMarks.changedSinceAsync(kept.folder, kept.marks)).length === 0)
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckNotNew, [messageId]);
  }

  private async changesOfAsync({ check, folder, marks }: KeptCheck): Promise<WorkCheckChanges> {
    if (!(await stat(folder).catch(() => null))?.isDirectory())
      throw new ServiceException(ErrorCode.Unavailable, Resources.workCheckFilesUnread, [check.messageId]);
    const now = await FileMarks.readAsync(folder, [...marks.keys()]);
    if ([...now].some(([path, mark]) => mark === Resources.unreadFileMark && marks.get(path) !== mark))
      throw new ServiceException(ErrorCode.Unavailable, Resources.workCheckFilesUnread, [check.messageId]);
    const key = createHash(Resources.keyDigestAlgorithm).update(JSON.stringify([...now])).digest("hex");
    const files = [...now].filter(([path, mark]) => marks.get(path) !== mark && marks.get(path) !== Resources.unreadFileMark).map(([path]) => path);
    return new WorkCheckChanges(check.messageId, check.at, files, key, FileMarks.uncomparedOf(marks, now));
  }

  private async requireKeptAsync(messageId: string): Promise<KeptCheck> {
    const kept = await this.store.findAsync(messageId);
    if (Object.isNull(kept))
      throw new ServiceException(ErrorCode.NotFound, Resources.workCheckNotFound, [messageId]);
    return kept;
  }

  private async requireEndedAsync(messageId: string, at: string): Promise<KeptCheck> {
    const kept = await this.requireKeptAsync(messageId);
    this.requireNoRewind(kept.check.chatId, messageId);
    const settled = await this.settledAsync(kept);
    if (settled.check.isRunning)
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckRuns, [messageId]);
    if (settled.check.at !== at)
      throw new ServiceException(ErrorCode.Conflict, Resources.workCheckNewer, [messageId]);
    return settled;
  }

  private async settledAsync(row: KeptCheck): Promise<KeptCheck> {
    if (!row.check.isRunning)
      return row;
    const running = this.running.get(row.check.messageId);
    if (!Object.isUndefined(running))
      return row.withCheck(running.check);
    const kept = await this.store.readAgainAsync(row);
    return kept.check.isRunning ? kept.withCheck(kept.check.with({ state: WorkCheckState.Failed, step: Resources.workCheckClosed })) : kept;
  }

  private async possibleAsync(reply: Message): Promise<readonly PossibleChecker[]> {
    const writerKind = reply.provenance?.requested.kind;
    const possible: PossibleChecker[] = [];
    for (const teammate of await this.services.teammates.listAsync()) {
      const checker = teammate.id === reply.teammateId ? null : await this.checkerOfAsync(teammate, reply.chatId, writerKind);
      if (!Object.isNull(checker))
        possible.push(checker);
    }
    return [...possible.filter(t => !t.candidate.isSameProvider), ...possible.filter(t => t.candidate.isSameProvider)];
  }

  private async checkerOfAsync(teammate: Teammate, chatId: string, writerKind: string | undefined): Promise<PossibleChecker | null> {
    const { providerId } = await this.services.chats.teammateInAsync(teammate, chatId);
    const provider = await this.services.providers.findAsync(providerId);
    if (Object.isNull(provider) || !this.callbacks.canReply(provider) || !this.services.registry.has(provider.kind))
      return null;
    const adapter = this.services.registry.get(provider.kind);
    const { model } = await this.callbacks.teammateSettingsOfAsync(teammate, provider.kind, chatId, AnswerLimit.none);
    return new PossibleChecker(new CheckCandidate(teammate.id, teammate.name, adapter.descriptor.displayName, provider.kind === writerKind, provider.id, model),
      await CheckerSession.reachOfAsync(adapter));
  }

  private showChange(running: RunningCheck, change: WorkChange): void {
    const uncompared = FileMarks.uncomparedOf(change.marks, change.marks);
    this.show(running, {
      files: change.marks.size, added: change.added, removed: change.removed,
      limits: [...change.left.length === 0 ? [] : [Resources.formatWorkCheckNotShown(running.check.checker, change.left)],
        ...uncompared.length === 0 ? [] : [Resources.formatWorkCheckNotCompared(uncompared)],
        ...change.isComplete ? [] : [Resources.workCheckIncomplete]]
    });
  }

  private show(running: RunningCheck, changes: Partial<WorkCheck>): void {
    running.signal.throwIfAborted();
    running.check = running.check.with(changes);
    this.publish(running.check.chatId);
  }

  private publish(chatId: string): void {
    this.publishing = this.publishing.then(() => this.publishAsync(chatId));
  }

  private async publishAsync(chatId: string): Promise<void> {
    try {
      this.services.events.publish(new Event(EventName.WorkChecksChanged, (await this.listAsync(new ChatIdParams(chatId))).toJson()));
    }
    catch (error) {
      this.services.log?.write(Resources.formatWorkCheckNotShownInChat(Resources.formatFailureKind(error)));
    }
  }

  private static openOf(found: readonly CheckerFault[], { faults }: CheckerReading, answer: string): readonly CheckerFault[] {
    const answers = CheckQuestions.readAnswers(answer);
    let last = found.length;
    return faults.map(t => {
      const known = found.find(u => u.number === t.number);
      if (Object.isUndefined(known))
        return new CheckerFault(++last, t.file, t.line, t.text);
      const reply = answers.find(u => u.number === t.number && !u.isFixed);
      return new CheckerFault(known.number, known.file, known.line, t.text, reply?.text ?? null);
    });
  }

  private static isSame(before: ReadonlyMap<string, string | null>, now: ReadonlyMap<string, string | null>): boolean {
    return now.size === before.size
      && [...now].every(([path, mark]) => !Resources.marksWithoutContent.includes(mark) && before.has(path) && before.get(path) === mark);
  }

  private static textOf(messages: readonly (Message | null)[]): string {
    return messages.filter(t => t !== null).flatMap(t => t.details).filter(t => t.kind === DetailKind.Text).map(t => t.text)
      .join(Resources.workCheckPartSeparator);
  }
}
