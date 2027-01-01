/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import {
  type AutomationAgreeParams, AutomationHoldParams, type AutomationIdParams, type AutomationOffer, AutomationRepeat, AutomationRule, AutomationRun,
  AutomationRunState, AutomationSaveParams, AutomationsPayload, type AutomationSwitchParams, type AutomationWatch, ChatCreateParams,
  ChatIdParams, ChatMemberParams, DetailKind, ErrorCode, Event, EventName, type Message, type MessageDetail, MessageIdParams, MessageStatus,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { AutomationPlace } from "../../enums/automation-place.js";
import type { IAutomationEngine } from "../../interfaces/i-automation-engine.js";
import type { IAutomationWatcher } from "../../interfaces/i-automation-watcher.js";
import type { IAutomationsService } from "../../interfaces/i-automations.service.js";
import type { IComputerZone } from "../../interfaces/i-computer-zone.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IProjectsService } from "../../interfaces/i-projects.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import type { AutomationCheck } from "../../models/automation-check.js";
import type { AutomationEvent } from "../../models/automation-event.js";
import type { AutomationFindings } from "../../models/automation-findings.js";
import { AutomationHold } from "../../models/automation-hold.js";
import type { AutomationMode } from "../../models/automation-mode.js";
import { AutomationModes } from "../../models/automation-modes.js";
import { AutomationQuestion } from "../../models/automation-question.js";
import { AutomationSend } from "../../models/automation-send.js";
import { Guid } from "../../models/guid.js";
import { JsonObjects } from "../../models/json-objects.js";
import { StoredAutomation } from "../../models/stored-automation.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { OrderedWork } from "../ordered-work.js";
import { AutomationStore } from "./automation-store.js";

export class AutomationsService implements IAutomationsService {
  private readonly store: AutomationStore;
  private readonly engine: IAutomationEngine;
  private readonly chats: IChatsService;
  private readonly messages: IMessagesService;
  private readonly projects: IProjectsService;
  private readonly teammates: ITeammatesService;
  private readonly zone: IComputerZone;
  private readonly watcher: IAutomationWatcher;
  private readonly events: IEventSink;
  private readonly timer: ITimer;
  private readonly log: ILog | null;
  private readonly work: OrderedWork = new OrderedWork();
  private readonly readAt: Map<string, number> = new Map();
  private readonly askedAt: Map<string, number> = new Map();
  private readonly closing: AbortController = new AbortController();
  private holding: AbortController = new AbortController();
  private waking: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  private running: Promise<void> | null = null;
  private reading: Promise<void> | null = null;
  private asking: Promise<void> | null = null;
  private outstanding: AutomationQuestion | null = null;
  private zoneReadAt: number = Number.NEGATIVE_INFINITY;
  private wereAgentsStopped: boolean = false;
  private toldHold: string | null = null;

  public constructor(context: DatabaseContext, engine: IAutomationEngine, chats: IChatsService, messages: IMessagesService, projects: IProjectsService,
    teammates: ITeammatesService, zone: IComputerZone, watcher: IAutomationWatcher, events: IEventSink, timer: ITimer, log: ILog | null) {
    this.store = new AutomationStore(context, log);
    this.engine = engine;
    this.chats = chats;
    this.messages = messages;
    this.projects = projects;
    this.teammates = teammates;
    this.zone = zone;
    this.watcher = watcher;
    this.events = events;
    this.timer = timer;
    this.log = log;
  }

  public start(): void {
    this.running ??= this.runAsync();
  }

  public wake(): void {
    this.waking.resolve();
  }

  public async stopClockAsync(): Promise<void> {
    this.closing.abort();
    await this.running;
    await this.reading;
    await this.asking;
  }

  public async listAsync(): Promise<AutomationsPayload> {
    const hold = await this.readHoldAsync();
    const payload = await this.payloadOfAsync(hold);
    this.toldHold ??= hold.key;
    if (this.toldHold !== hold.key) {
      this.toldHold = String.empty;
      this.wake();
    }
    return payload;
  }

  private async readHoldAsync(): Promise<AutomationHold> {
    const { isHeld, isUnsaved, isLostOnClose, isUnknown } = await this.store.readHoldAsync();
    const isStopped = this.holding.signal.aborted;
    return new AutomationHold(isStopped || isHeld, isUnsaved, isLostOnClose, isUnknown && !isStopped);
  }

  private async payloadOfAsync({ isHeld, isUnsaved, isLostOnClose, isUnknown }: AutomationHold): Promise<AutomationsPayload> {
    const automations = await Promise.all((await this.store.listAsync()).map(async t => t.toAutomation(await this.offerOfAsync(t))));
    return new AutomationsPayload(automations, await this.store.listRunsAsync(), isHeld, this.engine.areAgentsStopped, isUnsaved, isLostOnClose,
      isUnknown);
  }

  public saveAsync(params: AutomationSaveParams): Promise<AutomationsPayload> {
    return this.putAsync(params, null);
  }

  public addAsync(rule: AutomationRule, shown: AutomationMode): Promise<AutomationsPayload> {
    return this.putAsync(new AutomationSaveParams(null, rule, null, shown.shown), shown);
  }

  private putAsync(params: AutomationSaveParams, shown: AutomationMode | null): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      const { rule, openedMode, shownMode } = params;
      await this.requireTargetsAsync(rule);
      const automations = await this.store.listAsync();
      const old = Object.isNull(params.automationId) ? null : AutomationsService.requireIn(automations, params.automationId);
      if (Object.isNull(old) && automations.length >= Resources.maximumAutomations)
        throw new ServiceException(ErrorCode.Conflict, Resources.automationsFull, []);
      const mode = await this.engine.automationModeAsync(rule.teammateId, rule.chatId, Object.isNull(shown) ? rule.mode : null);
      if (!Object.isNull(shown) && !shown.isSame(mode))
        throw new ServiceException(ErrorCode.Conflict, Resources.automationModeMoved, [rule.teammateId]);
      if (!mode.isWithin(shownMode) || !Object.isNull(old) && !old.mode.isAt(openedMode))
        throw new ServiceException(ErrorCode.Conflict, Resources.automationModeOutdated, [rule.teammateId]);
      const kept = new AutomationRule(rule.name, rule.teammateId, rule.projectId, rule.chatId, rule.text, mode.id, rule.time, rule.watch);
      const zone = await this.zone.readAsync();
      const dueAt = this.requireNext(rule, zone);
      if (Object.isNull(old)) {
        await this.store.putAsync(StoredAutomation.create(Guid.createVersion7().toString(), kept, mode, dueAt, zone));
        return;
      }
      const isPlaceKept = old.rule.teammateId === rule.teammateId && old.rule.projectId === rule.projectId;
      const saved = old.with({ rule: kept, mode: old.mode.savedAgain(mode), dueAt: old.isOn ? dueAt : null, zone, failures: 0, note: null,
        ...isPlaceKept ? {} : { ownChatId: null } });
      const isSameWork = AutomationsService.workOf(old) === AutomationsService.workOf(saved);
      const isRaised = old.mode.isRaisedTo(mode);
      const next = isRaised ? AutomationsService.unagreed(saved, AutomationModes.raisedNoteOf(mode.level)) : isSameWork ? saved : saved.unwatched();
      await this.store.putAsync(next);
      if (isRaised || !isSameWork)
        this.readAt.delete(old.id);
    });
  }

  public removeAsync(params: AutomationIdParams): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      await this.requireAsync(params.automationId);
      await this.store.removeAsync(params.automationId);
      await this.cancelRepliesAsync(params.automationId);
    });
  }

  public switchAsync(params: AutomationSwitchParams): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      const automation = await this.requireAsync(params.automationId);
      const zone = await this.zone.readAsync();
      const dueAt = params.isOn ? this.requireNext(automation.rule, zone) : null;
      await this.store.putAsync(automation.unwatched().with({ isOn: params.isOn, dueAt, zone, failures: 0, note: null }));
      this.readAt.delete(automation.id);
    });
  }

  public agreeAsync(params: AutomationAgreeParams): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      const automation = await this.requireAsync(params.automationId);
      const mode = await this.currentModeOfAsync(automation);
      if (Object.isNull(mode) || !automation.isUnagreed || automation.offerOf(mode)?.key !== params.offerKey) {
        await this.tellAsync();
        throw new ServiceException(ErrorCode.Conflict, Resources.automationOfferPassed, [automation.id]);
      }
      await this.store.putAsync(automation.unwatched().with({ mode, isOn: false, dueAt: null, note: null }));
      this.readAt.delete(automation.id);
    });
  }

  public runNowAsync(params: AutomationIdParams): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      await this.settleAsync();
      const automation = await this.requireAsync(params.automationId);
      const refusal = await this.refusalAsync();
      if (!Object.isNull(refusal))
        throw new ServiceException(ErrorCode.Conflict, refusal, []);
      const runs = await this.store.listRunsAsync();
      if (runs.some(t => t.automationId === automation.id && t.isOpen))
        throw new ServiceException(ErrorCode.Conflict, Resources.automationStillWorks, []);
      if (runs.filter(t => t.isOpen).length >= Resources.automationsAtOnce)
        throw new ServiceException(ErrorCode.Conflict, Resources.automationsBusy, []);
      if (await this.isTargetBusyAsync(automation))
        throw new ServiceException(ErrorCode.Conflict, Resources.automationChatBusy, []);
      const now = this.timer.now();
      const { dueAt } = automation;
      if (Object.isNull(dueAt) || dueAt > now)
        await this.launchAsync(automation, [], now, Resources.automationStartedByPerson);
      else
        await this.launchAsync(AutomationsService.movedOn(automation.with({ note: null }), dueAt, now),
          AutomationsService.missedOf(automation, dueAt, now), now, Resources.automationStartedByPerson);
    });
  }

  public stopAsync(params: AutomationIdParams): Promise<AutomationsPayload> {
    return this.changeAsync(async () => {
      await this.cancelRepliesAsync(params.automationId);
    });
  }

  public async holdAsync(params: AutomationHoldParams): Promise<AutomationsPayload> {
    if (params.isHeld)
      this.holding.abort();
    return await this.changeAsync(async () => {
      if (!params.isHeld) {
        await this.store.resumeAsync();
        this.holding = new AbortController();
        return;
      }
      await this.holdAllAsync();
    }, true);
  }

  public async checkAsync(): Promise<void> {
    await this.work.runAsync(async () => {
      await this.retryHoldAsync();
      const { areAgentsStopped } = this.engine;
      let isChanged = areAgentsStopped !== this.wereAgentsStopped;
      this.wereAgentsStopped = areAgentsStopped;
      isChanged = await this.moveToZoneAsync() || isChanged;
      isChanged = await this.settleAsync() || isChanged;
      for (const { id } of await this.store.listAsync())
        await this.dropUnansweredAsync(id);
      if (!await this.isHeldAsync())
        for (const { id } of await this.store.listAsync()) {
          const automation = (await this.store.listAsync()).find(t => t.id === id);
          if (!Object.isUndefined(automation) && automation.isOn && !this.isStopping)
            isChanged = await this.checkOneAsync(automation) || isChanged;
        }
      if (isChanged)
        await this.tellAsync();
    }, false);
  }

  public async watchAsync(): Promise<void> {
    for (let next = await this.nextUnreadAsync(); !Object.isNull(next); next = await this.nextUnreadAsync())
      await this.readOneAsync(next.automation, next.watch);
  }

  public async askAsync(): Promise<void> {
    for (const { id } of await this.store.listAsync())
      await this.askOneAsync(id);
  }

  private async holdAllAsync(): Promise<void> {
    this.holding.abort();
    const note = (error: unknown): void => this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
    await this.saveHoldAsync().catch(note);
    const isStopped = await this.stopAllRepliesAsync().catch((error: unknown) => {
      note(error);
      return false;
    });
    if (isStopped)
      return;
    await this.tellAsync().catch(note);
    throw new ServiceException(ErrorCode.Internal, Resources.automationsNotAllStopped, []);
  }

  private async saveHoldAsync(): Promise<void> {
    await this.store.holdAsync(() => this.withdrawOutstandingAsync());
  }

  private async withdrawOutstandingAsync(): Promise<StoredAutomation | null> {
    return Object.isNull(this.outstanding) ? null : await this.withdrawnAsync(this.outstanding);
  }

  private async retryHoldAsync(): Promise<void> {
    this.toldHold ??= (await this.readHoldAsync()).key;
    await this.store.retryHoldAsync(() => this.withdrawOutstandingAsync())
      .catch((error: unknown) => this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error))));
    if ((await this.readHoldAsync()).key !== this.toldHold)
      await this.tellAsync();
  }

  private async changeAsync(workAsync: () => Promise<void>, isUrgent: boolean = false): Promise<AutomationsPayload> {
    return await this.work.runAsync(async () => {
      await workAsync();
      try {
        await this.settleAsync().catch((error: unknown) => this.rejectToldAsync(error));
        return await this.tellAsync();
      }
      finally {
        this.wake();
      }
    }, isUrgent);
  }

  private async rejectToldAsync(failure: unknown): Promise<never> {
    await this.tellAsync().catch((error: unknown) => this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error))));
    throw failure;
  }

  private async tellAsync(): Promise<AutomationsPayload> {
    this.toldHold ??= String.empty;
    const hold = await this.readHoldAsync();
    const payload = await this.payloadOfAsync(hold);
    this.events.publish(new Event(EventName.AutomationsChanged, payload.toJson()));
    this.toldHold = hold.key;
    return payload;
  }

  private async runAsync(): Promise<void> {
    while (!this.closing.signal.aborted) {
      this.waking = Promise.withResolvers<void>();
      this.reading ??= this.readAllAsync();
      let wait: number = Resources.automationCheckInterval;
      try {
        await this.checkAsync();
        this.asking ??= this.askAllAsync();
        wait = await this.waitOfAsync();
      }
      catch (error) {
        this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
      }
      const settled = new AbortController();
      await Promise.race([this.waking.promise,
        this.timer.delayAsync(wait, AbortSignal.any([this.closing.signal, settled.signal])).catch(() => undefined)]);
      settled.abort();
    }
  }

  private async readAllAsync(): Promise<void> {
    try {
      await this.watchAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
    }
    finally {
      this.reading = null;
    }
  }

  private async askAllAsync(): Promise<void> {
    try {
      await this.askAsync();
    }
    catch (error) {
      this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
    }
    finally {
      this.asking = null;
    }
  }

  private async waitOfAsync(): Promise<number> {
    if ((await this.store.listRunsAsync()).some(t => t.isOpen))
      return Resources.automationFollowInterval;
    const now = this.timer.now();
    const next = Math.min(...(await this.store.listAsync()).flatMap(t => t.isOn && !Object.isNull(t.dueAt) && t.dueAt > now ? [t.dueAt - now] : []));
    return Math.min(next, Resources.automationCheckInterval);
  }

  private get isStopping(): boolean {
    return this.closing.signal.aborted || this.holding.signal.aborted;
  }

  private get stopped(): AbortSignal {
    return AbortSignal.any([this.closing.signal, this.holding.signal]);
  }

  private async isHeldAsync(): Promise<boolean> {
    return !Object.isNull(await this.refusalAsync());
  }

  private async refusalAsync(): Promise<string | null> {
    if (this.isStopping || this.engine.areAgentsStopped)
      return Resources.automationsAreHeld;
    const { isHeld, isUnknown } = await this.store.readHoldAsync();
    if (isHeld)
      return Resources.automationsAreHeld;
    return isUnknown ? Resources.automationsHoldUnread : null;
  }

  private async moveToZoneAsync(): Promise<boolean> {
    const now = this.timer.now();
    const timed = (await this.store.listAsync()).filter(t => t.isOn && !Object.isNull(t.rule.time) && Object.isNull(t.rule.time.hours));
    if (timed.length === 0 || now < this.zoneReadAt + Resources.zoneReadInterval && !timed.some(t => !Object.isNull(t.dueAt) && t.dueAt <= now))
      return false;
    const zone = await this.zone.readAsync();
    this.zoneReadAt = now;
    const moved = timed.filter(t => t.zone !== zone);
    for (const automation of moved) {
      const { rule: { time }, dueAt } = automation;
      const isKept = Object.isNull(time) || Object.isNull(dueAt) || dueAt <= now;
      await this.store.putAsync(automation.with({ zone, dueAt: isKept ? dueAt : time.nextAfter(now, zone) ?? now }));
    }
    return moved.length > 0;
  }

  private async nextUnreadAsync(): Promise<{ readonly automation: StoredAutomation; readonly watch: AutomationWatch } | null> {
    if (await this.isHeldAsync())
      return null;
    const readUntil = this.timer.now() - Resources.automationWatchInterval;
    const [next] = (await this.store.listAsync()).flatMap(t => {
      const { id, rule: { watch }, isOn, events } = t;
      const readAt = this.readAt.get(id) ?? Number.NEGATIVE_INFINITY;
      return isOn && !Object.isNull(watch) && events.length < Resources.automationEventsKept && readAt <= readUntil ? [{ automation: t, watch, readAt }] : [];
    }).toSorted((t, u) => t.readAt === u.readAt ? 0 : t.readAt - u.readAt);
    return next ?? null;
  }

  private async readOneAsync(automation: StoredAutomation, watch: AutomationWatch): Promise<void> {
    const { id, cursor, generation } = automation;
    this.readAt.set(id, this.timer.now());
    const { stopped } = this;
    let found: AutomationFindings | null = null;
    let unread: string | null = null;
    try {
      found = await this.watcher.readAsync(watch, cursor, stopped);
    }
    catch (error) {
      if (stopped.aborted)
        return;
      unread = AutomationsService.unreadOf(error);
      if (unread !== automation.unread)
        this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
    }
    await this.work.runAsync(async () => {
      const current = (await this.store.listAsync()).find(t => t.id === id);
      if (!Object.isUndefined(current) && current.isOn && current.generation === generation)
        await this.keepReadAsync(current, found, unread);
    }, false);
  }

  private async keepReadAsync(automation: StoredAutomation, found: AutomationFindings | null, unread: string | null): Promise<void> {
    const place = Object.isNull(found) ? AutomationPlace.Same : automation.origin?.placeOf(found.origin, found.place) ?? found.place;
    const offNote = AutomationsService.offNoteOf(place);
    if (!Object.isNull(offNote)) {
      await this.turnOffAsync(automation, offNote, place);
      return;
    }
    const isPassedOver = place === AutomationPlace.Lost;
    const isTold = unread !== automation.unread || isPassedOver;
    const cursor = found?.cursor ?? automation.cursor;
    if (!isTold && cursor === automation.cursor)
      return;
    const events = new Map(automation.events.map(t => [t.key, t]));
    for (const event of found?.events ?? [])
      if (!events.has(event.key))
        events.set(event.key, event);
    await this.store.putBothAsync(automation.with({ cursor, origin: found?.origin ?? automation.origin, events: [...events.values()], unread }), isPassedOver
      ? [AutomationsService.unstarted(automation, AutomationRunState.Missed, this.timer.now(), Resources.automationEventsPassedOver)] : []);
    if (isTold)
      await this.tellAsync();
    if (events.size > 0)
      this.wake();
  }

  private async turnOffAsync(automation: StoredAutomation, note: string, place: AutomationPlace): Promise<void> {
    await this.store.putBothAsync(automation.unwatched().with({ isOn: false, note }), [AutomationsService.unstarted(automation, AutomationRunState.Missed,
      this.timer.now(), place === AutomationPlace.OtherAccount ? Resources.automationAccountReplaced : Resources.automationRepositoryReplaced)]);
    await this.tellAsync();
  }

  private static offNoteOf(place: AutomationPlace): string | null {
    switch (place) {
      case AutomationPlace.OtherRepository:
        return Resources.automationOtherRepository;
      case AutomationPlace.OtherAccount:
        return Resources.automationOtherAccount;
      default:
        return null;
    }
  }

  private static unreadOf(error: unknown): string {
    return error instanceof ServiceException ? error.message : Resources.automationWatchFailed;
  }

  private async askOneAsync(id: string): Promise<void> {
    const question = await this.work.runAsync(() => this.questionOfAsync(id), false);
    if (Object.isNull(question))
      return;
    const { automation: { note }, watch, origin, actorIds, stopped } = question;
    let check: AutomationCheck | null = null;
    let unread: string = String.empty;
    try {
      check = await this.watcher.checkAsync(watch, origin, actorIds, stopped);
    }
    catch (error) {
      unread = AutomationsService.unreadOf(error);
      if (!stopped.aborted && unread !== note)
        this.log?.write(Resources.formatAutomationsNotChecked(Resources.formatFailureKind(error)));
    }
    await this.work.runAsync(async () => {
      this.outstanding = null;
      const automation = await this.askedAsync(question);
      if (stopped.aborted)
        await this.store.putBothAsync(await this.withdrawnAsync(question), []);
      else if (!Object.isNull(automation))
        await (Object.isNull(check) ? this.keepWaitingAsync(id, question, unread) : this.takeAnswerAsync(automation, question, check));
    }, false);
  }

  private async askedAsync(question: AutomationQuestion): Promise<StoredAutomation | null> {
    return (await this.store.listAsync()).find(t => t.id === question.automation.id && question.isAbout(t)) ?? null;
  }

  private async withdrawnAsync(question: AutomationQuestion): Promise<StoredAutomation | null> {
    const automation = await this.askedAsync(question);
    return Object.isNull(automation) ? null : question.withdrawnFrom(automation);
  }

  private async questionOfAsync(id: string): Promise<AutomationQuestion | null> {
    await this.dropUnansweredAsync(id);
    const now = this.timer.now();
    const automation = (await this.store.listAsync()).find(t => t.id === id);
    if (Object.isUndefined(automation) || now < (this.askedAt.get(id) ?? Number.NEGATIVE_INFINITY) + Resources.automationWatchInterval)
      return null;
    const { rule: { watch }, origin, events } = automation;
    if (events.length === 0 || Object.isNull(watch) || Object.isNull(origin) || !await this.isReadyAsync(automation))
      return null;
    const question = new AutomationQuestion(automation, watch, origin, now, this.stopped);
    if (question.isFirst)
      await this.store.putAsync(question.asked);
    this.askedAt.delete(id);
    this.outstanding = question;
    return question;
  }

  private async isReadyAsync(automation: StoredAutomation): Promise<boolean> {
    if (await this.isHeldAsync())
      return false;
    const open = (await this.store.listRunsAsync()).filter(t => t.isOpen);
    if (open.length >= Resources.automationsAtOnce || open.some(t => t.automationId === automation.id) || await this.isTargetBusyAsync(automation))
      return false;
    return !await this.waitsAsync(automation);
  }

  private async waitsAsync(automation: StoredAutomation): Promise<boolean> {
    const note = await this.waitReasonOfAsync(automation, this.recentStartsOf(automation));
    if (Object.isNull(note))
      return false;
    if (automation.note !== note) {
      await this.store.putAsync(automation.with({ note }));
      await this.tellAsync();
    }
    return true;
  }

  private recentStartsOf({ starts }: StoredAutomation): readonly number[] {
    const since = this.timer.now() - Resources.automationStartsPeriod;
    return starts.filter(t => t > since);
  }

  private async dropUnansweredAsync(id: string): Promise<void> {
    const now = this.timer.now();
    for (const automation of (await this.store.listAsync()).filter(t => t.id === id && t.events.some(u => u.hasWaitedLong(now)))) {
      const events = automation.events.filter(t => !t.hasWaitedLong(now));
      await this.store.putBothAsync(automation.with({ events, note: events.length === 0 ? null : automation.note }),
        [this.refused(automation, automation.events.filter(t => t.hasWaitedLong(now)), Resources.automationNotAnswered)]);
      await this.tellAsync();
    }
  }

  private async keepWaitingAsync(id: string, question: AutomationQuestion, note: string): Promise<void> {
    await this.dropUnansweredAsync(id);
    const automation = await this.requireAsync(id);
    if (!automation.events.some(t => question.includes(t)))
      return;
    this.askedAt.set(id, question.askedAt);
    if (automation.note === note)
      return;
    await this.store.putAsync(automation.with({ note }));
    await this.tellAsync();
  }

  private async takeAnswerAsync(asked: StoredAutomation, question: AutomationQuestion, { place, writerIds }: AutomationCheck): Promise<void> {
    const offNote = AutomationsService.offNoteOf(place);
    if (!Object.isNull(offNote)) {
      await this.turnOffAsync(asked, offNote, place);
      return;
    }
    await this.dropUnansweredAsync(asked.id);
    const automation = await this.requireAsync(asked.id);
    const refused = automation.events.filter(t => question.includes(t) && !writerIds.includes(t.actorId));
    const kept = automation.with({ note: null, starts: this.recentStartsOf(automation),
      events: automation.events.filter(t => !refused.includes(t)).map(t => question.includes(t) ? t.answered() : t) });
    const reason = place === AutomationPlace.Hidden ? Resources.automationRepositoryUnseen : Resources.automationCannotWrite;
    await this.store.putBothAsync(kept, refused.length === 0 ? [] : [this.refused(automation, refused, reason)]);
    const allowed = kept.events.filter(t => question.includes(t));
    if (allowed.length > 0 && await this.isReadyAsync(kept))
      await this.launchAsync(kept.with({ events: kept.events.filter(t => !allowed.includes(t)) }), [], this.timer.now(),
        Resources.formatAutomationEvents(allowed), allowed);
    await this.tellAsync();
    this.wake();
  }

  private refused(automation: StoredAutomation, events: readonly AutomationEvent[], reason: string): AutomationRun {
    return AutomationsService.unstarted(automation, AutomationRunState.Skipped, this.timer.now(), Resources.formatAutomationNotStartedAfter(events, reason));
  }

  private static workOf({ rule: { teammateId, projectId, chatId, text, watch }, mode: { kind, id, level } }: StoredAutomation): string {
    return JSON.stringify([teammateId, projectId, chatId, text, watch, kind, id, level]);
  }

  private async offerOfAsync(automation: StoredAutomation): Promise<AutomationOffer | null> {
    const mode = automation.isUnagreed ? await this.currentModeOfAsync(automation) : null;
    return Object.isNull(mode) ? null : automation.offerOf(mode);
  }

  private async currentModeOfAsync({ rule, mode }: StoredAutomation): Promise<AutomationMode | null> {
    try {
      return await this.engine.automationModeAsync(rule.teammateId, rule.chatId, mode.id);
    }
    catch (error) {
      if (error instanceof ServiceException)
        return null;
      throw error;
    }
  }

  private async settleAsync(): Promise<boolean> {
    let isChanged = false;
    for (const run of await this.store.listRunsAsync()) {
      if (!run.isOpen || Object.isNull(run.replyId))
        continue;
      const next = AutomationsService.settledOf(run, await this.lastReplyAsync(run.replyId), this.timer.now());
      if (next === run)
        continue;
      isChanged = true;
      const automation = (await this.store.listAsync()).find(t => t.id === run.automationId) ?? null;
      await this.store.putBothAsync(Object.isNull(automation) ? null : AutomationsService.countedAfter(automation, next), [next]);
    }
    return isChanged;
  }

  private static countedAfter(automation: StoredAutomation, { state, reason }: AutomationRun): StoredAutomation {
    switch (state) {
      case AutomationRunState.Failed:
        return AutomationsService.failed(automation, reason);
      case AutomationRunState.Done:
        return automation.with({ failures: 0 });
      default:
        return automation;
    }
  }

  private async lastReplyAsync(replyId: string): Promise<Message | null> {
    const reply = await this.messages.findAsync(replyId);
    if (Object.isNull(reply) || reply.status !== MessageStatus.Moved && Object.isNull(AutomationsService.handOffOf(reply)))
      return reply;
    const next = (await this.messages.listOutlinesAsync(reply.chatId, reply.sequence)).find(t => t.inReplyTo === reply.inReplyTo);
    return Object.isUndefined(next) ? reply : await this.lastReplyAsync(next.id);
  }

  private static handOffOf(reply: Message): MessageDetail | null {
    const last = reply.details.at(-1);
    return reply.status === MessageStatus.Completed && JsonObjects.is(last?.payload)
      && last.payload[ProtocolResources.sourceField] === ProtocolResources.usageHandOffSource ? last : null;
  }

  private static settledOf(run: AutomationRun, reply: Message | null, now: number): AutomationRun {
    const end = reply?.endedAt ?? new Date(now).toISOString();
    if (Object.isNull(reply))
      return run.withState(AutomationRunState.Stopped, end, Resources.automationReplyGone);
    switch (reply.status) {
      case MessageStatus.Pending:
      case MessageStatus.Running:
        return run.state === AutomationRunState.Working ? run : run.withState(AutomationRunState.Working, null);
      case MessageStatus.AwaitingApproval:
        return run.state === AutomationRunState.WaitsForPerson ? run : run.withState(AutomationRunState.WaitsForPerson, null);
      case MessageStatus.Completed: {
        const handOff = AutomationsService.handOffOf(reply);
        return Object.isNull(handOff) ? run.withState(AutomationRunState.Done, end) : run.withState(AutomationRunState.Failed, end, handOff.text);
      }
      case MessageStatus.Moved:
      case MessageStatus.Cancelled:
      case MessageStatus.Interrupted:
        return run.withState(AutomationRunState.Stopped, end);
      default:
        return run.withState(AutomationRunState.Failed, end, reply.details.findLast(t => t.kind === DetailKind.Error)?.text ?? Resources.automationReplyFailed);
    }
  }

  private static unagreed(automation: StoredAutomation, note: string): StoredAutomation {
    return automation.unwatched().with({ failures: 0, isOn: false, dueAt: null, note });
  }

  private static failed(automation: StoredAutomation, reason: string | null): StoredAutomation {
    if (AutomationModes.isRaisedNote(reason))
      return AutomationsService.unagreed(automation, reason);
    const failures = automation.failures + 1;
    return failures < Resources.automationFailuresAllowed ? automation.with({ failures })
      : automation.unwatched().with({ failures, isOn: false, dueAt: null, note: Resources.formatAutomationTurnedOff(failures, reason) });
  }

  private async checkOneAsync(automation: StoredAutomation): Promise<boolean> {
    const now = this.timer.now();
    const { dueAt } = automation;
    if (Object.isNull(dueAt) || dueAt > now)
      return false;
    const runs = await this.store.listRunsAsync();
    const open = runs.find(t => t.automationId === automation.id && t.isOpen);
    if (!Object.isUndefined(open)) {
      const reason = open.state === AutomationRunState.WaitsForPerson ? Resources.automationSkippedWaiting : Resources.automationSkippedWorking;
      const skipped = AutomationsService.unstarted(automation, AutomationRunState.Skipped, AutomationsService.lastDueOf(automation, dueAt, now), reason);
      await this.store.putBothAsync(AutomationsService.movedOn(automation, dueAt, now), [...AutomationsService.missedOf(automation, dueAt, now), skipped]);
      return true;
    }
    if (runs.filter(t => t.isOpen).length >= Resources.automationsAtOnce || await this.isTargetBusyAsync(automation))
      return false;
    if (await this.waitsAsync(automation))
      return false;
    await this.launchDueAsync(automation.with({ note: null }), dueAt, now);
    return true;
  }

  private async waitReasonOfAsync({ rule, ownChatId, sender, dueAt }: StoredAutomation, starts: readonly number[]): Promise<string | null> {
    if (Object.isNull(dueAt) && starts.length >= Resources.automationStartsAllowed)
      return Resources.automationStartsReached;
    const usage = await this.engine.automationUsageAsync(rule.teammateId, rule.chatId ?? ownChatId, sender);
    return Object.isNull(usage) ? null : Resources.formatAutomationUsedUp(usage.until);
  }

  private async launchDueAsync(automation: StoredAutomation, dueAt: number, now: number): Promise<void> {
    const last = AutomationsService.lastDueOf(automation, dueAt, now);
    await this.launchAsync(AutomationsService.movedOn(automation, dueAt, now), AutomationsService.missedOf(automation, dueAt, now), last,
      now - last > Resources.automationLateAfter ? Resources.automationLate : null);
  }

  private async launchAsync(due: StoredAutomation, missed: readonly AutomationRun[], dueAt: number, reason: string | null,
    events: readonly AutomationEvent[] = []): Promise<void> {
    const now = this.timer.now();
    const automation = events.length === 0 ? due : due.with({ starts: [...due.starts, now] });
    const { rule } = automation;
    const id = Guid.createVersion7().toString();
    const startedAt = new Date(now).toISOString();
    const runOf = (state: AutomationRunState, endedAt: string | null, text: string | null, chatId: string | null, replyId: string | null): AutomationRun =>
      new AutomationRun(id, automation.id, rule.name, state, new Date(dueAt).toISOString(), startedAt, endedAt, text, chatId, replyId);
    try {
      const chatId = await this.chatOfAsync(automation);
      const ownChatId = Object.isNull(rule.chatId) ? chatId : null;
      await this.engine.sendAutomationAsync(new AutomationSend(chatId, rule.teammateId, Resources.formatAutomationText(rule.text, events), rule.name,
        automation.sender, !Object.isNull(ownChatId) && ownChatId === automation.ownChatId), this.holding.signal, (reply, transaction) =>
        this.store.putBothAsync(automation.with({ ownChatId }), [...missed, runOf(AutomationRunState.Working, null, reason, chatId, reply.id)], transaction));
    }
    catch (error) {
      this.log?.write(Resources.formatAutomationNotStarted(automation.id, Resources.formatFailureKind(error)));
      if (!(await this.store.listRunsAsync()).some(t => t.id === id)) {
        const isStopped = this.holding.signal.aborted;
        const text = isStopped ? null : error instanceof ServiceException ? error.message : Resources.automationReplyFailed;
        const { ownChatId } = await this.requireAsync(automation.id);
        const kept = automation.with({ ownChatId });
        await this.store.putBothAsync(isStopped ? kept : AutomationsService.failed(kept, text), [...missed,
          runOf(isStopped ? AutomationRunState.Stopped : AutomationRunState.Failed, startedAt, text, rule.chatId ?? ownChatId, null)]);
      }
    }
    if (this.holding.signal.aborted)
      await this.cancelRepliesAsync(automation.id);
  }

  private requireNext(rule: AutomationRule, zone: string): number | null {
    const next = AutomationsService.nextOf(rule, this.timer.now(), zone);
    if (!Object.isNull(rule.time) && Object.isNull(next))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.automationTimePassed, []);
    return next;
  }

  private static nextOf(rule: AutomationRule, after: number, zone: string): number | null {
    return rule.time?.nextAfter(after, zone) ?? null;
  }

  private static dueUntil({ rule, zone }: StoredAutomation, dueAt: number, now: number): readonly number[] {
    const times = [dueAt];
    if (rule.time?.repeat !== AutomationRepeat.Once)
      for (let next = AutomationsService.nextOf(rule, dueAt, zone); !Object.isNull(next) && next <= now; next = AutomationsService.nextOf(rule, next, zone))
        times.push(next);
    return times;
  }

  private static lastDueOf(automation: StoredAutomation, dueAt: number, now: number): number {
    return Math.max(...AutomationsService.dueUntil(automation, dueAt, now));
  }

  private static missedOf(automation: StoredAutomation, dueAt: number, now: number): readonly AutomationRun[] {
    const missed = AutomationsService.dueUntil(automation, dueAt, now).length - 1;
    return missed === 0 ? [] : [AutomationsService.unstarted(automation, AutomationRunState.Missed, dueAt, Resources.formatAutomationMissed(missed))];
  }

  private static movedOn(automation: StoredAutomation, dueAt: number, now: number): StoredAutomation {
    const { rule, zone } = automation;
    const last = AutomationsService.lastDueOf(automation, dueAt, now);
    const next = rule.time?.repeat === AutomationRepeat.Once ? null : AutomationsService.nextOf(rule, last, zone);
    return automation.with({ dueAt: next, isOn: automation.isOn && !Object.isNull(next) });
  }

  private async chatOfAsync(automation: StoredAutomation): Promise<string> {
    const { rule, ownChatId } = automation;
    if (!Object.isNull(rule.chatId))
      return rule.chatId;
    if (!Object.isNull(ownChatId) && !Object.isNull(await this.chats.findAsync(ownChatId))
      && !Object.isNull(await this.chats.findMemberAsync(new ChatMemberParams(ownChatId, rule.teammateId))))
      return ownChatId;
    const chat = await this.engine.createChatAsync(new ChatCreateParams(rule.projectId, rule.name, rule.teammateId));
    await this.store.putAsync((await this.requireAsync(automation.id)).with({ ownChatId: chat.id }));
    this.events.publish(new Event(EventName.StateInvalidated, null));
    return chat.id;
  }

  private async isTargetBusyAsync(automation: StoredAutomation): Promise<boolean> {
    const chatId = automation.rule.chatId ?? automation.ownChatId;
    return !Object.isNull(chatId) && await this.engine.isChatBusyAsync(chatId);
  }

  private async stopAllRepliesAsync(): Promise<boolean> {
    const missed = await this.cancelRepliesAsync(null);
    return missed.length === 0 || !(await this.engine.listAutomationRepliesAsync(null)).some(t => missed.includes(t.id));
  }

  private async cancelRepliesAsync(automationId: string | null): Promise<readonly string[]> {
    const missed: string[] = [];
    for (const reply of await this.engine.listAutomationRepliesAsync(automationId))
      try {
        await this.engine.cancelAsync(new MessageIdParams(reply.id));
      }
      catch (error) {
        this.log?.write(Resources.formatAutomationNotStopped(reply.id, Resources.formatFailureKind(error)));
        missed.push(reply.id);
      }
    return missed;
  }

  private async requireTargetsAsync(rule: AutomationRule): Promise<void> {
    if (Object.isNull(await this.teammates.findAsync(rule.teammateId)))
      throw new ServiceException(ErrorCode.NotFound, Resources.automationTeammateGone, [rule.teammateId]);
    if (!Object.isNull(rule.projectId) && !(await this.projects.listProjectsAsync()).some(t => t.id === rule.projectId))
      throw new ServiceException(ErrorCode.NotFound, Resources.automationProjectGone, [rule.projectId]);
    if (Object.isNull(rule.chatId))
      return;
    if (Object.isNull(await this.chats.findAsync(rule.chatId)))
      throw new ServiceException(ErrorCode.NotFound, Resources.automationChatGone, [rule.chatId]);
    if (!(await this.chats.listMembersAsync(new ChatIdParams(rule.chatId))).some(t => t.teammateId === rule.teammateId))
      throw new ServiceException(ErrorCode.InvalidParams, Resources.automationNotInChat, [rule.chatId, rule.teammateId]);
  }

  private async requireAsync(id: string): Promise<StoredAutomation> {
    return AutomationsService.requireIn(await this.store.listAsync(), id);
  }

  private static requireIn(automations: readonly StoredAutomation[], id: string): StoredAutomation {
    const automation = automations.find(t => t.id === id);
    if (Object.isUndefined(automation))
      throw new ServiceException(ErrorCode.NotFound, Resources.automationGone, [id]);
    return automation;
  }

  private static unstarted(automation: StoredAutomation, state: AutomationRunState, dueAt: number, reason: string): AutomationRun {
    return new AutomationRun(Guid.createVersion7().toString(), automation.id, automation.rule.name, state, new Date(dueAt).toISOString(), null, null, reason,
      null, null);
  }
}
