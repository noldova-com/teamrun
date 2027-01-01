/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { randomBytes } from "node:crypto";

import "@noldova/context.core";
import type { SqlTransaction } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { DetailKind, type ForkedSession, InstructionKey, MentionResolver, type MentionToken, type Message, MessageAuthor, type MessageDetail, MessageListParams,
  MessagePage,
  MessagePageParams, MessageStatus, ReplyDivision, ReplyPlan, Resources as ProtocolResources, type Teammate, TeammateMention } from "@noldova/teamrun.protocol";

import { HandoverForm } from "../../enums/handover-form.js";
import type { IChatsService } from "../../interfaces/i-chats.service.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { ITeammatesService } from "../../interfaces/i-teammates.service.js";
import { ContextPrompt } from "../../models/context-prompt.js";
import { MentionLine } from "../../models/mention-line.js";
import { SummaryPrompt } from "../../models/summary-prompt.js";
import { Resources } from "../../resources.js";
import type { InstructionEditStore } from "../instructions/instruction-edit-store.js";
import type { PersonFlagStore } from "../person-flags/person-flag-store.js";
import type { ChatSummary } from "../sustain/chat-summary.js";
import { SharedSteps } from "../shared-steps.js";
import { Handover } from "../sustain/handover.js";
import { HandoverPrompt } from "../sustain/handover-prompt.js";
import { HandoverStep } from "../sustain/handover-step.js";
import { HandoverSummary } from "../sustain/handover-summary.js";
import { HandoverTurn } from "../sustain/handover-turn.js";
import { HandoverReply } from "../sustain/handover-reply.js";
import { AttachmentStore } from "./attachment-store.js";

export class ParticipantContext {
  private readonly messages: IMessagesService;
  private readonly teammates: ITeammatesService;
  private readonly chats: IChatsService;
  private readonly instructions: InstructionEditStore | null;
  private readonly flags: PersonFlagStore | null;

  public constructor(messages: IMessagesService, teammates: ITeammatesService, chats: IChatsService, instructions: InstructionEditStore | null = null,
    flags: PersonFlagStore | null = null) {
    this.messages = messages;
    this.teammates = teammates;
    this.chats = chats;
    this.instructions = instructions;
    this.flags = flags;
  }

  private editsAsync(): Promise<ReadonlyMap<string, string>> {
    return Object.isNull(this.instructions) ? Promise.resolve(Resources.noInstructionEdits) : this.instructions.readTextsAsync();
  }

  public async createAsync(reply: Message, sent: Message, nativeSessionId: string | null, fork: ForkedSession | null = null,
    handOffs: readonly Message[] = [], kind: string | null = null): Promise<string> {
    return (await this.writeAsync(reply, sent, nativeSessionId, fork, handOffs, kind)).text;
  }

  public async createKeptAsync(reply: Message, sent: Message, nativeSessionId: string, kind: string, handOffs: readonly Message[],
    continued: Message | null): Promise<string | null> {
    const prompt = await this.writeAsync(continued ?? reply, sent, nativeSessionId, null, handOffs, kind);
    const stopped = Object.isNull(continued) ? [] : [await this.createContinuedAsync(continued, true)];
    return prompt.isWhole && stopped.every(t => t.length <= Resources.joinPreambleMaximumCharacters)
      ? [prompt.text, ...stopped].join(Resources.transcriptSeparator) : null;
  }

  public async fitsWholeAsync(last: Message, sent: Message): Promise<boolean> {
    return (await this.writeAsync(last.withSequence(sent.sequence), sent, null, null, [], null)).isWhole;
  }

  private async writeAsync(reply: Message, sent: Message, nativeSessionId: string | null, fork: ForkedSession | null, handOffs: readonly Message[],
    kind: string | null): Promise<ContextPrompt> {
    const sessionKind = kind ?? reply.provenance?.requested.kind;
    const teammates = await this.teammatesAsync();
    const edits = await this.editsAsync();
    const titles = await this.titlesAsync([sent, ...handOffs]);
    const lines = new Map<number, string>();
    const recipients = new Map<string, (string | null)[]>();
    const answered = new Set<string>();
    const whole = new Set([sent.id, ...handOffs.map(t => t.id)]);
    const steers = new Map<string, Message[]>();
    const took = new Map<string, boolean>();
    const waits = new Set<string>();
    let remaining = Resources.joinPreambleMaximumCharacters;
    let before = reply.sequence;
    let omitted = false;
    let done = false;
    let late: MessagePage | null = null;
    let lateRead = false;
    let covered: HandoverSummary | null = null;
    let coveredBy: Message | null = null;
    let endedLate = false;
    const steps = await SharedSteps.startAsync(this.messages);
    while (!done) {
      const page: MessagePage = !Object.isNull(late) ? late
        : await this.messages.pageAsync(new MessagePageParams(reply.chatId, before, null, Resources.contextPageSize));
      late = null;
      await this.addTitlesAsync(titles, page.messages);
      for (const message of [...page.messages].reverse()) {
        if (!endedLate && !Object.isNull(covered) && !Object.isNull(coveredBy) && message.sequence <= covered.through) {
          const note: Message = coveredBy;
          const askedAt = ParticipantContext.askedAtOf(note);
          done = Object.isNull(askedAt);
          endedLate = true;
          if (!Object.isNull(askedAt)) {
            const before: number = covered.through + 1;
            const isUnread = (t: Message): boolean => Object.isNull(nativeSessionId)
              || !ParticipantContext.isPreviousReply(t, reply, nativeSessionId, fork, sessionKind);
            const ended = (await this.messages.listEndedAfterAsync(reply.chatId, before, askedAt)).filter(t => t.id !== note.id && isUnread(t));
            const unread = (await this.messages.listRepliesEndedAfterAsync(reply.chatId, reply.teammateId, before, askedAt))
              .filter(t => (Object.isNull(t.startedAt) || t.startedAt > askedAt) && isUnread(t));
            late = new MessagePage(await this.withAskedAsync(ended, unread, sent), false, false, page.count);
          }
          break;
        }
        if (ParticipantContext.isResetOf(message, reply.teammateId)) {
          done = true;
          break;
        }
        const summary: HandoverSummary | null = Object.isNull(covered) && ParticipantContext.notesOwnCompactionOf(message, reply.teammateId)
          && (Object.isNull(nativeSessionId) || ParticipantContext.compactedSessionOf(message) === nativeSessionId)
          ? ParticipantContext.ownSummaryOf(message) : null;
        if (!Object.isNull(summary)) {
          covered = summary;
          coveredBy = message;
          if (!Object.isNull(nativeSessionId))
            continue;
          const text = Resources.formatOwnCompactionSummary(summary.text, edits);
          lines.set(summary.through, text);
          remaining = Math.max(0, remaining - text.length - Resources.transcriptSeparator.length);
          continue;
        }
        if (!lateRead && !Object.isNull(nativeSessionId) && ParticipantContext.isPreviousReply(message, reply, nativeSessionId, fork, sessionKind)
          && !Object.isNull(message.startedAt)) {
          if (message.provenance?.commandAlone === true && !Object.isNull(message.inReplyTo)) {
            waits.add(message.inReplyTo);
            continue;
          }
          lateRead = true;
          const isUnread = (t: Message): boolean => !ParticipantContext.isPreviousReply(t, reply, nativeSessionId, fork, sessionKind);
          const ended = (await this.messages.listEndedAfterAsync(reply.chatId, message.sequence, message.startedAt)).filter(isUnread);
          const unread = (await this.messages.listRepliesEndedAfterAsync(reply.chatId, reply.teammateId, message.sequence, message.startedAt)).filter(isUnread);
          late = new MessagePage(await this.withAskedAsync(ended, unread, sent), false, false, page.count);
          break;
        }
        const into = ParticipantContext.steeredIntoOf(message);
        if (!Object.isNull(into) && !Object.isNull(nativeSessionId)) {
          const isTaken = took.get(into) ?? await this.hasTakenAsync(into, reply, nativeSessionId, fork, sessionKind);
          took.set(into, isTaken);
          if (isTaken)
            continue;
        }
        if (message.author === MessageAuthor.Provider && !Object.isNull(message.inReplyTo)) {
          if (ParticipantContext.waitsFor(message, reply.teammateId))
            waits.add(message.inReplyTo);
          else if (message.teammateId === reply.teammateId)
            answered.add(message.inReplyTo);
          else
            ParticipantContext.addRecipient(recipients, message.inReplyTo, message.teammateName);
        }
        if (message.id === sent.id || (message.author === MessageAuthor.User && waits.has(message.id)))
          continue;
        const steered = steers.get(message.id) ?? [];
        const steerLines = new Map<string, string>();
        for (const steer of steered) {
          const line = String(lines.get(steer.sequence));
          steerLines.set(steer.id, line);
          lines.delete(steer.sequence);
          remaining += line.length + Resources.transcriptSeparator.length;
        }
        const text = this.dividedOf(message, steered, steerLines, t => this.textOf(t, teammates));
        if (text.length === 0)
          continue;
        const prefix = this.prefixOf(message, titles, recipients.get(message.id), answered.has(message.id));
        const available = Math.max(0, remaining - prefix.length - Resources.transcriptSeparator.length);
        if (available === 0) {
          omitted = true;
          done = true;
          break;
        }
        const tail = text.length > available ? text.slice(-available) : text;
        lines.set(message.sequence, prefix + tail);
        if (!Object.isNull(into) && !whole.has(into))
          steers.set(into, [...steers.get(into) ?? [], message]);
        remaining -= prefix.length + tail.length + Resources.transcriptSeparator.length;
        if (text.length > available) {
          omitted = true;
          done = true;
          break;
        }
      }
      if (!Object.isNull(late))
        continue;
      const [earliest] = page.messages;
      if (Object.isUndefined(earliest) || !page.hasEarlier)
        done = true;
      else {
        before = earliest.sequence;
        await steps.nextAsync();
      }
    }
    const text = this.askedTextOf(sent, reply, teammates) + await this.flagsPromptAsync(sent, reply, edits);
    const ordered = (): string => [...lines].sort((a, b) => a[0] - b[0]).map(t => t[1]).join(Resources.transcriptSeparator);
    const omission = omitted ? Resources.formatInstruction(InstructionKey.Omitted, edits) + Resources.transcriptSeparator : String.empty;
    lines.set(sent.sequence, this.prefixOf(sent, titles, [], false, true) + text);
    const closes = this.closesOf(reply, sent, handOffs, lines, teammates);
    const transcript = omission + ordered();
    const opening = transcript.length === 0 ? [] : [Resources.formatParticipantContext(reply.teammateName, Object.isNull(nativeSessionId), transcript, edits)];
    return new ContextPrompt([...opening, ...closes].join(Resources.transcriptSeparator), !omitted);
  }

  public async createUrgentAsync(message: Message): Promise<string> {
    return this.prefixOf(message, await this.titlesAsync([message]), [], false, true) + this.textOf(message, await this.teammatesAsync());
  }

  public async createContinuedAsync(stopped: Message, withTools: boolean = false): Promise<string> {
    const steers = await this.steersIntoAsync(stopped);
    const teammates = await this.teammatesAsync();
    const lines = this.steerLinesOf(steers, await this.titlesAsync(steers), teammates);
    return ParticipantContext.continuedOf(stopped, this.dividedOf(stopped, steers, lines,
      t => withTools ? this.handoverTextOf(t, HandoverForm.Whole, teammates) : this.textOf(t, teammates)), await this.editsAsync());
  }

  private static continuedOf(stopped: Message, written: string, edits: ReadonlyMap<string, string>): string {
    const woken = ParticipantContext.wakeNoteOf(stopped);
    if (Object.isUndefined(woken))
      return Resources.formatSustainContinued(written, edits);
    return [Resources.formatSustainWoken(woken.text), written.length === 0 ? Resources.sustainWokenStopped : Resources.formatSustainContinued(written, edits)]
      .join(Resources.transcriptSeparator);
  }

  public static isWoken(stopped: Message | null): boolean {
    return !Object.isNull(stopped) && !Object.isUndefined(ParticipantContext.wakeNoteOf(stopped));
  }

  public static keepingWakeOf(stopped: Message, before: Message | null): Message {
    const woken = Object.isNull(before) || ParticipantContext.isWoken(stopped) ? undefined : ParticipantContext.wakeNoteOf(before);
    return Object.isUndefined(woken) ? stopped : stopped.withDetail(woken);
  }

  private static wakeNoteOf(reply: Message): MessageDetail | undefined {
    return reply.details.find(t => ParticipantContext.fieldOf(t.payload, ProtocolResources.sourceField) === Resources.wakeSource);
  }

  public async createHandoverAsync(reply: Message, sent: Message, continued: Message | null, handOffs: readonly Message[], windowTokens: number | null,
    instructions: string | null, summary: ChatSummary | null = null, maximumBytes: number = Number.MAX_SAFE_INTEGER): Promise<HandoverPrompt | null> {
    const chat = await this.chatBeforeAsync(reply, continued);
    const steers = Object.isNull(continued) ? [] : await this.steersIntoAsync(continued);
    const teammates = await this.teammatesAsync();
    const edits = await this.editsAsync();
    const titles = await this.titlesAsync([...chat, sent, ...steers]);
    const compacted = Object.isNull(summary) ? null : ParticipantContext.summaryOf([...chat, continued ?? reply], reply.teammateId, summary);
    const all = await this.turnsOfAsync(reply, sent.id, chat, teammates, titles, edits, new Set(handOffs.map(t => t.id)), compacted?.through ?? null);
    const text = this.askedTextOf(sent, reply, teammates) + await this.flagsPromptAsync(sent, reply, edits);
    const asked = this.prefixOf(sent, titles, [], false, true) + text;
    const lines = new Map<number, string>([...all.map((t): [number, string] => [t.sequence, t.text]), [sent.sequence, asked]]);
    const closes = this.closesOf(reply, sent, handOffs, lines, teammates);
    const turns = all.filter(t => lines.has(t.sequence));
    const opening = Resources.formatParticipantContext(reply.teammateName, true, lines.has(sent.sequence) ? Resources.transcriptSeparator + asked : String.empty,
      edits);
    const room = Handover.budgetOf(windowTokens, [instructions, opening, ...closes.map(t => Resources.transcriptSeparator + t)].filter(t => Object.isString(t)),
      sent.attachments, maximumBytes);
    const stopped = Object.isNull(continued) ? null : new HandoverReply(ParticipantContext.stepsOf(continued), continued.sequence, edits);
    const written = Object.isNull(continued) || Object.isNull(stopped) ? []
      : [this.stoppedTextOf(continued, stopped, steers, this.steerLinesOf(steers, titles, teammates), room, turns, compacted, teammates, edits)];
    const budget = room - written.reduce((sum, t) => sum + Handover.bytesOf(Resources.transcriptSeparator + t), 0);
    const history = Handover.choose(reply.chatId, turns, budget, compacted, edits);
    if (Object.isNull(history))
      return null;
    const transcript = [...history.text.length === 0 ? [] : [history.text], ...lines.has(sent.sequence) ? [asked] : []].join(Resources.transcriptSeparator);
    const first = chat.find(t => t.sequence === turns[0]?.sequence);
    const answer = Resources.formatHandoverCarriedAnswer(lines.has(sent.sequence), !Object.isNull(continued), stopped?.shortened, stopped?.leftOut);
    return new HandoverPrompt([Resources.formatParticipantContext(reply.teammateName, true, transcript, edits), ...closes, ...written].join(Resources.transcriptSeparator),
      [...Handover.carriedOf(turns, history.kept, Object.isUndefined(first) ? null : ParticipantContext.authorOf(first), compacted, history.covered,
        history.shortened),
        ...Object.isNull(answer) ? [] : [answer]],
      history.kept.size + history.covered.size < turns.length || history.shortened.size > 0 || (stopped?.isCut ?? false));
  }

  private stoppedTextOf(continued: Message, stopped: HandoverReply, steers: readonly Message[], lines: ReadonlyMap<string, string>, room: number,
    turns: readonly HandoverTurn[], summary: HandoverSummary | null, teammates: ReadonlyMap<string, Teammate>, edits: ReadonlyMap<string, string>): string {
    const whole = ParticipantContext.continuedOf(continued, this.shownOf(continued, stopped, steers, lines, teammates), edits);
    const note = Resources.formatHandoverReplyCut(continued.sequence, continued.chatId, edits);
    const bare = ParticipantContext.continuedOf(continued, ParticipantContext.joined([note, this.shownOf(continued, null, steers, lines, teammates)]), edits);
    const history = Handover.totalOf(continued.chatId, turns, summary, edits);
    const least = Handover.leastOf(continued.chatId, turns, edits);
    const limit = room - Handover.bytesOf(Resources.transcriptSeparator) - least;
    let most = limit - Handover.bytesOf(bare) - Handover.bytesOf(Resources.transcriptSeparator);
    if (Handover.bytesOf(Resources.transcriptSeparator + whole) + history <= room)
      return whole;
    let wanted = Math.max(most + least - history, Math.floor(most / 2));
    for (;;) {
      stopped.fit(wanted, most);
      const shown = ParticipantContext.joined([note, this.shownOf(continued, stopped, steers, lines, teammates)]);
      const text = stopped.isCut ? ParticipantContext.continuedOf(continued, shown, edits) : whole;
      const over = Handover.bytesOf(text) - limit;
      if (over <= 0 || most < 0)
        return text;
      most -= over;
      wanted = most;
    }
  }

  private shownOf(continued: Message, stopped: HandoverReply | null, steers: readonly Message[], lines: ReadonlyMap<string, string>,
    teammates: ReadonlyMap<string, Teammate>): string {
    return this.dividedOf(continued, steers, lines, t => ParticipantContext.formatted(t,
      ParticipantContext.joined(ParticipantContext.stepsOf(t).map(u => stopped?.textOf(u.sequence) ?? String.empty)), teammates));
  }

  public async createSummaryPromptAsync(reply: Message, sent: Message, continued: Message | null, windowTokens: number | null,
    maximumBytes: number = Number.MAX_SAFE_INTEGER): Promise<SummaryPrompt | null> {
    const chat = await this.chatBeforeAsync(reply, continued);
    const point = ParticipantContext.pointOf([...chat, continued ?? reply], reply.teammateId);
    if (Object.isUndefined(point))
      return null;
    const through = ParticipantContext.throughOf(point);
    const earlier = chat.filter(t => t.sequence <= through);
    const edits = await this.editsAsync();
    const turns = await this.turnsOfAsync(reply, sent.id, earlier, await this.teammatesAsync(), await this.titlesAsync(earlier), edits);
    const budget = Handover.budgetOf(windowTokens, [Resources.formatOwnSummaryPrompt(String.empty, edits)], [], maximumBytes);
    const history = Handover.choose(reply.chatId, turns, budget, null, edits);
    return Object.isNull(history) ? null : new SummaryPrompt(through, Resources.formatOwnSummaryPrompt(history.text, edits));
  }

  public async createCompactionPromptAsync(reply: Message, triggerId: string | null, windowTokens: number): Promise<SummaryPrompt | null> {
    const chat = [...await this.chatBeforeAsync(reply, null), reply];
    const point = ParticipantContext.pointOf(chat, reply.teammateId);
    const earlier = Object.isUndefined(point) ? chat : ParticipantContext.sinceOf(chat, point);
    const edits = await this.editsAsync();
    const turns = await this.turnsOfAsync(reply, triggerId, earlier, await this.teammatesAsync(), await this.titlesAsync(earlier), edits);
    const asked = Handover.bytesOf(Resources.formatOwnSummaryPrompt(String.empty, edits));
    const budget = windowTokens - Math.floor(windowTokens / Resources.ownCompactionKeptDivisor) - asked;
    const history = Handover.choose(reply.chatId, turns, budget, ParticipantContext.ownSummaryOf(point), edits);
    return Object.isNull(history) ? null : new SummaryPrompt(reply.sequence, Resources.formatOwnSummaryPrompt(history.text, edits));
  }

  public async transcriptSinceCompactionAsync(reply: Message): Promise<string> {
    const chat = [...await this.chatBeforeAsync(reply, null), reply];
    const point = ParticipantContext.pointOf(chat, reply.teammateId);
    const since = Object.isUndefined(point) ? chat : ParticipantContext.sinceOf(chat, point);
    const teammates = await this.teammatesAsync();
    const summary = ParticipantContext.ownSummaryOf(point);
    return [...Object.isNull(summary) ? [] : [summary.text],
      ...since.map(t => this.handoverTextOf(t, HandoverForm.Whole, teammates))].join(Resources.transcriptSeparator);
  }

  public async compactedAsync(reply: Message, continued: Message | null): Promise<boolean> {
    return !Object.isUndefined(ParticipantContext.pointOf([...await this.chatBeforeAsync(reply, continued), continued ?? reply], reply.teammateId));
  }

  public static asksToCompact(message: Message): boolean {
    return message.attachments.length === 0 && ParticipantContext.commandOf(message) === Resources.compactCommand;
  }

  public static commandOf(message: Message): string | null {
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.lineSeparator);
    let rest = String.empty;
    let last = 0;
    for (const span of MentionResolver.find(text, message.mentions)) {
      rest += text.slice(last, span.start);
      last = span.end;
    }
    const command = (rest + text.slice(last)).trim();
    return Resources.slashCommandPattern.test(command) ? command : null;
  }

  private static authorOf(message: Message): string | null {
    return message.author === MessageAuthor.User ? message.sender?.name ?? null : message.teammateName;
  }

  private static hasTools(message: Message): boolean {
    return message.details.some(t => !t.isNested && (t.kind === DetailKind.Command || t.kind === DetailKind.FileChange || t.kind === DetailKind.SubAgent));
  }

  private closesOf(reply: Message, sent: Message, handOffs: readonly Message[], lines: Map<number, string>, teammates: ReadonlyMap<string, Teammate>): string[] {
    const teammateId = reply.teammateId;
    return Object.isNull(teammateId) ? [] : [sent, ...handOffs].flatMap(t => t.author === MessageAuthor.Provider && !Object.isNull(t.teammateName)
      ? [this.closeOf(t, t.teammateName, teammateId, lines, teammates)] : []);
  }

  private closeOf(handOff: Message, name: string, teammateId: string, lines: Map<number, string>, teammates: ReadonlyMap<string, Teammate>): string {
    const addressed = this.addressedTo(handOff, teammateId, teammates);
    if (addressed === this.textOf(handOff, teammates))
      lines.delete(handOff.sequence);
    return Resources.formatHandOff(name, addressed);
  }

  private addressedTo(message: Message, teammateId: string, teammates: ReadonlyMap<string, Teammate>): string {
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.transcriptSeparator);
    const available = [...teammates.values()].map(t => new TeammateMention(t.id, t.name));
    const spans = MentionResolver.findAddressed(text, available)
      .map(t => new MentionLine(t.mention.teammateId, text.lastIndexOf(Resources.lineSeparator, t.start - 1) + 1));
    const starts = [...new Set(spans.map(t => t.start))];
    const parts = starts.filter(start => spans.some(t => t.start === start && t.teammateId === teammateId))
      .map(start => text.slice(start, starts.find(t => t > start) ?? text.length).trim());
    if (parts.length === 0)
      return this.textOf(message, teammates);
    return MentionResolver.rewrite(parts.join(Resources.transcriptSeparator), t => ParticipantContext.nameOf(t, message, teammates));
  }

  private textOf(message: Message, teammates: ReadonlyMap<string, Teammate>): string {
    const texts = message.details.map(t => ParticipantContext.plainOf(t)).filter(t => Object.isString(t));
    return ParticipantContext.formatted(message, texts.join(Resources.transcriptSeparator).trim(), teammates);
  }

  private dividedOf(reply: Message, steers: readonly Message[], lines: ReadonlyMap<string, string>, textOf: (part: Message) => string): string {
    return ReplyDivision.partsOf(reply, steers).flatMap((part, index) => {
      const text = textOf(reply.withDetails(part.details));
      const said = index === 0 || text.length === 0 ? text : Resources.replyGoesOnLabel + text;
      return [said, ...Object.isNull(part.steer) ? [] : [Resources.steeredLabel + String(lines.get(part.steer.id))]];
    }).filter(t => t.length > 0).join(Resources.transcriptSeparator);
  }

  private async steersIntoAsync(reply: Message): Promise<readonly Message[]> {
    const later = await this.messages.listAsync(new MessageListParams(reply.chatId, reply.sequence));
    return later.filter(t => ParticipantContext.steeredIntoOf(t) === reply.id);
  }

  private steerLinesOf(steers: readonly Message[], titles: ReadonlyMap<string, string | null>, teammates: ReadonlyMap<string, Teammate>)
    : ReadonlyMap<string, string> {
    return new Map(steers.map(t => [t.id, this.prefixOf(t, titles) + this.textOf(t, teammates)]));
  }

  private static plainOf(detail: MessageDetail): string | null | undefined {
    return detail.kind === DetailKind.Plan ? ReplyPlan.ofDetails([detail])?.text : detail.kind === DetailKind.Text ? detail.text : null;
  }

  private static formatted(message: Message, text: string, teammates: ReadonlyMap<string, Teammate>): string {
    if (message.sender?.outside === true)
      return Resources.formatOutsideText(text, randomBytes(Resources.outsideTagIdBytes).toString("base64url"));
    return AttachmentStore.formatPrompt(MentionResolver.rewrite(text, t => ParticipantContext.nameOf(t, message, teammates)), message.attachments);
  }

  private handoverTextOf(message: Message, form: HandoverForm, teammates: ReadonlyMap<string, Teammate>,
    edits: ReadonlyMap<string, string> = Resources.noInstructionEdits): string {
    return message.author === MessageAuthor.User ? this.textOf(message, teammates)
      : ParticipantContext.formatted(message,
        ParticipantContext.joined(ParticipantContext.stepsOf(message).map(t => t.textOf(form, message.sequence, edits))), teammates);
  }

  private static joined(parts: readonly string[]): string {
    return parts.filter(t => t.trim().length > 0).join(Resources.transcriptSeparator).trim();
  }

  private static stepsOf(message: Message): readonly HandoverStep[] {
    return message.details.filter(t => !t.isNested).flatMap(t => {
      const plain = ParticipantContext.plainOf(t);
      if (Object.isString(plain))
        return [new HandoverStep(t.sequence, plain)];
      if (t.kind === DetailKind.Command || t.kind === DetailKind.FileChange || t.kind === DetailKind.SubAgent) {
        const end = t.text.indexOf(Resources.lineSeparator);
        const output = end < 0 ? String.empty : t.text.slice(end + 1).trim();
        return [new HandoverStep(t.sequence, null, Resources.formatHandoverTool(end < 0 ? t.text : t.text.slice(0, end)), output.length === 0 ? null : output)];
      }
      return t.kind === DetailKind.Note && Object.isString(ParticipantContext.fieldOf(t.payload, Resources.toolUseIdField))
        ? [new HandoverStep(t.sequence, null, null, t.text)] : [];
    });
  }

  private askedTextOf(sent: Message, reply: Message, teammates: ReadonlyMap<string, Teammate>): string {
    const prompt = ParticipantContext.promptOf(sent);
    if (!Object.isNull(prompt))
      return prompt;
    const text = this.textOf(sent, teammates);
    const role = sent.details.filter(t => t.kind === DetailKind.Text
      && ParticipantContext.fieldOf(t.payload, Resources.organizationRoleTeammateIdField) === reply.teammateId)
      .map(t => ParticipantContext.fieldOf(t.payload, Resources.organizationRoleField)).find(t => Object.isString(t));
    return Object.isString(role) ? Resources.formatOrganizationRolePrompt(role, text) : text;
  }

  private async flagsPromptAsync(sent: Message, reply: Message, edits: ReadonlyMap<string, string>): Promise<string> {
    if (Object.isNull(this.flags) || sent.author !== MessageAuthor.User || !Object.isNull(sent.sender) || !Object.isNull(ParticipantContext.commandOf(sent)))
      return String.empty;
    return await this.flags.promptOfAsync(reply.chatId, reply.teammateId, edits);
  }

  private static promptOf(message: Message): string | null {
    const prompt = message.details.filter(t => t.kind === DetailKind.Text).map(t => ParticipantContext.fieldOf(t.payload, Resources.promptField)).find(t => Object.isString(t));
    return Object.isString(prompt) ? prompt : null;
  }

  public static async isResetSinceAsync(messages: IMessagesService, reply: Message, before: number = Resources.maximumReplySequence,
    transaction?: SqlTransaction): Promise<boolean> {
    const opener = await ParticipantContext.sessionOpenerOfAsync(messages, reply, transaction);
    return (await messages.listAsync(new MessageListParams(reply.chatId, opener.sequence, [DetailKind.Note]), transaction))
      .some(t => t.sequence < before && ParticipantContext.isResetOf(t, reply.teammateId));
  }

  public static async isLeftByResetAsync(messages: IMessagesService, reply: Message): Promise<boolean> {
    const opener = await ParticipantContext.sessionOpenerOfAsync(messages, reply);
    return opener.id !== reply.id && await ParticipantContext.isResetSinceAsync(messages, opener);
  }

  private static async sessionOpenerOfAsync(messages: IMessagesService, reply: Message, transaction?: SqlTransaction): Promise<Message> {
    const isWake = !Object.isUndefined(ParticipantContext.wakeNoteOf(reply));
    const source = isWake && !Object.isNull(reply.inReplyTo) ? await messages.findAsync(reply.inReplyTo, transaction) : null;
    return Object.isNull(source) ? reply : ParticipantContext.sessionOpenerOfAsync(messages, source, transaction);
  }

  public static isResetOf(message: Message, teammateId: string | null): boolean {
    return message.author === MessageAuthor.TeamRun && message.details.some(t => t.kind === DetailKind.Note
      && ParticipantContext.fieldOf(t.payload, ProtocolResources.sourceField) === ProtocolResources.sessionResetSource
      && ParticipantContext.fieldOf(t.payload, ProtocolResources.teammateIdField) === teammateId);
  }

  public static steeredIntoOf(message: Message): string | null {
    return ReplyDivision.steeredIntoOf(message);
  }

  private static fieldOf(payload: JsonValue | null, name: string): JsonValue | undefined {
    return ParticipantContext.isJsonObject(payload) ? payload[name] : undefined;
  }

  private async chatBeforeAsync(reply: Message, continued: Message | null): Promise<readonly Message[]> {
    const end = continued ?? reply;
    const chat = await this.listBeforeAsync(reply);
    const reset = chat.findLastIndex(t => ParticipantContext.isResetOf(t, reply.teammateId));
    const waits = new Set(chat.filter(t => ParticipantContext.waitsFor(t, reply.teammateId)).map(t => t.inReplyTo));
    return chat.slice(reset + 1).filter(t => t.sequence < end.sequence && (t.author !== MessageAuthor.User || !waits.has(t.id)));
  }

  private async listBeforeAsync(reply: Message): Promise<readonly Message[]> {
    const steps = await SharedSteps.startAsync(this.messages);
    const read = new Map<string, Message>();
    for (let after = -1, count = 1; count > 0 && after < reply.sequence - 1;) {
      const part = await this.messages.listFirstAsync(new MessageListParams(reply.chatId, after < 0 ? null : after));
      for (const message of part) {
        read.set(message.id, message);
        after = message.sequence;
      }
      count = part.length;
      await steps.nextAsync();
    }
    return [...read.values()].filter(t => t.sequence < reply.sequence).toSorted((t, u) => t.sequence - u.sequence);
  }

  private async withAskedAsync(ended: readonly Message[], unread: readonly Message[], sent: Message): Promise<readonly Message[]> {
    const read = new Set([sent.id, ...ended.map(t => t.id)]);
    const added: Message[] = [];
    for (const { inReplyTo } of unread) {
      const asked = Object.isNull(inReplyTo) || read.has(inReplyTo) ? null : await this.messages.findAsync(inReplyTo);
      if (asked?.author !== MessageAuthor.User)
        continue;
      read.add(asked.id);
      added.push(asked);
    }
    return [...ended, ...added].toSorted((t, u) => t.sequence - u.sequence);
  }

  private async hasTakenAsync(replyId: string, reply: Message, sessionId: string, fork: ForkedSession | null, kind: string | undefined): Promise<boolean> {
    const into = await this.messages.findAsync(replyId);
    return !Object.isNull(into) && ParticipantContext.isPreviousReply(into, reply, sessionId, fork, kind);
  }

  private static waitsFor(message: Message, teammateId: string | null): boolean {
    return message.author === MessageAuthor.Provider && message.teammateId === teammateId && message.status === MessageStatus.Pending;
  }

  private async teammatesAsync(): Promise<ReadonlyMap<string, Teammate>> {
    return new Map((await this.teammates.listAsync()).map(t => [t.id, t]));
  }

  private async titlesAsync(messages: readonly Message[]): Promise<Map<string, string | null>> {
    const titles = new Map<string, string | null>();
    await this.addTitlesAsync(titles, messages);
    return titles;
  }

  private async addTitlesAsync(titles: Map<string, string | null>, messages: readonly Message[]): Promise<void> {
    for (const message of messages) {
      const chatId = message.author === MessageAuthor.User ? message.sender?.chatId : undefined;
      if (!Object.isUndefined(chatId) && !titles.has(chatId))
        titles.set(chatId, (await this.chats.findAsync(chatId))?.title ?? null);
    }
  }

  private async turnsOfAsync(reply: Message, sentId: string | null, chat: readonly Message[], teammates: ReadonlyMap<string, Teammate>,
    titles: ReadonlyMap<string, string | null>, edits: ReadonlyMap<string, string>, whole: ReadonlySet<string> = new Set(), through: number | null = null)
    : Promise<readonly HandoverTurn[]> {
    const recipients = new Map<string, (string | null)[]>();
    const answered = new Set<string>();
    for (const message of chat) {
      if (message.author !== MessageAuthor.Provider || Object.isNull(message.inReplyTo))
        continue;
      if (message.teammateId === reply.teammateId)
        answered.add(message.inReplyTo);
      else
        ParticipantContext.addRecipient(recipients, message.inReplyTo, message.teammateName);
    }
    const steers = ParticipantContext.steersOf(chat.filter(t => t.id !== sentId), whole, through);
    const placed = new Set([...steers.values()].flat());
    const steps = await SharedSteps.startAsync(this.messages);
    const turns: HandoverTurn[] = [];
    for (const t of chat.filter(u => u.id !== sentId && !placed.has(u))) {
      await steps.nextWhenLongAsync();
      const own = steers.get(t.id) ?? [];
      const lines = new Map(own.map(u => [u.id, this.prefixOf(u, titles, recipients.get(u.id), answered.has(u.id)) + this.textOf(u, teammates)]));
      const body = this.dividedOf(t, own, lines, u => this.handoverTextOf(u, HandoverForm.Cut, teammates, edits));
      const isCut = t.author !== MessageAuthor.User && ParticipantContext.stepsOf(t).some(u => u.isCut);
      const prefix = this.prefixOf(t, titles, recipients.get(t.id), answered.has(t.id));
      if (body.length > 0)
        turns.push(new HandoverTurn(t.sequence, prefix + body, isCut, ParticipantContext.hasTools(t), own.map(u => u.sequence),
          () => this.shortOf(t, own, lines, body, prefix, teammates, edits)));
    }
    await steps.nextAsync();
    return turns;
  }

  private shortOf(message: Message, steers: readonly Message[], lines: ReadonlyMap<string, string>, body: string, prefix: string,
    teammates: ReadonlyMap<string, Teammate>, edits: ReadonlyMap<string, string>): string | null {
    const short = this.dividedOf(message, steers, lines, t => this.handoverTextOf(t, HandoverForm.Line, teammates));
    return short === body ? null
      : prefix + ParticipantContext.joined([Resources.formatHandoverReplyCut(message.sequence, message.chatId, edits), short]);
  }

  private static steersOf(chat: readonly Message[], whole: ReadonlySet<string>, through: number | null): ReadonlyMap<string, readonly Message[]> {
    const replies = new Map(chat.filter(t => t.author === MessageAuthor.Provider && !whole.has(t.id)).map(t => [t.id, t]));
    const steers = new Map<string, Message[]>();
    for (const message of chat) {
      const into = ParticipantContext.steeredIntoOf(message);
      const reply = Object.isNull(into) ? undefined : replies.get(into);
      if (!Object.isUndefined(reply) && (Object.isNull(through) || (reply.sequence <= through) === (message.sequence <= through)))
        steers.set(reply.id, [...steers.get(reply.id) ?? [], message]);
    }
    return steers;
  }

  private static summaryOf(chat: readonly Message[], teammateId: string | null, summary: ChatSummary): HandoverSummary | null {
    const point = ParticipantContext.pointOf(chat, teammateId);
    return Object.isUndefined(point) ? null : new HandoverSummary(summary.text, ParticipantContext.throughOf(point), summary.author, summary.isCompaction);
  }

  private static askedAtOf(note: Message): string | null {
    const askedAt = note.details.map(t => ParticipantContext.fieldOf(t.payload, Resources.summaryAskedAtField)).find(t => Object.isString(t));
    return Object.isString(askedAt) ? askedAt : null;
  }

  private static compactedSessionOf(note: Message): JsonValue | undefined {
    return note.details.map(t => ParticipantContext.fieldOf(t.payload, Resources.compactedSessionField)).find(t => Object.isString(t));
  }

  private static ownSummaryOf(point: Message | undefined): HandoverSummary | null {
    const text = point?.details.map(t => ParticipantContext.fieldOf(t.payload, ProtocolResources.summaryField)).find(t => Object.isString(t));
    return Object.isUndefined(point) || !Object.isString(text) ? null : new HandoverSummary(text, ParticipantContext.throughOf(point), null, true);
  }

  private static pointOf(chat: readonly Message[], teammateId: string | null): Message | undefined {
    return chat.findLast(t => ((t.author === MessageAuthor.Provider && t.teammateId === teammateId) || ParticipantContext.isOwnCompactionOf(t, teammateId))
      && t.details.some(d => d.kind === DetailKind.Note && Object.isNull(d.parentSequence)
        && ParticipantContext.fieldOf(d.payload, Resources.compactionField) === true));
  }

  private static throughOf(point: Message): number {
    const through = point.details.map(t => ParticipantContext.fieldOf(t.payload, ProtocolResources.throughSequenceField)).find(t => Object.isNumber(t));
    return Object.isNumber(through) ? through : point.sequence - 1;
  }

  private static sinceOf(chat: readonly Message[], point: Message): readonly Message[] {
    const through = ParticipantContext.throughOf(point);
    return chat.filter(t => t.sequence > through && t.id !== point.id);
  }

  private static isOwnCompactionOf(message: Message, teammateId: string | null): boolean {
    return message.author === MessageAuthor.TeamRun && ParticipantContext.notesOwnCompactionOf(message, teammateId);
  }

  private static notesOwnCompactionOf(message: Message, teammateId: string | null): boolean {
    return message.details.some(t => t.kind === DetailKind.Note
      && ParticipantContext.fieldOf(t.payload, ProtocolResources.sourceField) === ProtocolResources.sessionCompactedSource
      && ParticipantContext.fieldOf(t.payload, ProtocolResources.teammateIdField) === teammateId);
  }

  private static isJsonObject(value: JsonValue | null): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private static nameOf(token: MentionToken, message: Message, teammates: ReadonlyMap<string, Teammate>): string {
    return teammates.get(token.teammateId)?.name ?? message.mentions.find(t => t.teammateId === token.teammateId)?.name ?? token.label;
  }

  private prefixOf(message: Message, titles: ReadonlyMap<string, string | null>, to: readonly (string | null)[] = [], you: boolean = false,
    answering: boolean = false): string {
    if (message.author === MessageAuthor.User) {
      const sender = message.sender;
      if (Object.isNull(sender))
        return Resources.transcriptUserPrefix;
      if (sender.commandLine)
        return Resources.commandLineSenderPrefix;
      if (Object.isNull(sender.teammateId) && !Object.isNull(sender.automation))
        return Resources.formatAutomationSenderPrefix(sender.name);
      if (sender.outside)
        return Resources.formatOutsideSenderPrefix(sender.name, answering);
      if (Object.isNull(sender.teammateId) && sender.name === Resources.wakeSenderName
        && message.details.some(t => !Object.isUndefined(ParticipantContext.fieldOf(t.payload, Resources.wakeIdField))))
        return Resources.wakeSenderPrefix;
      const title = titles.get(sender.chatId) ?? null;
      return Object.isNull(sender.teammateId) ? Resources.formatDefaultSenderPrefix(sender.name, title, sender.chatId, to, you)
        : Resources.formatSenderPrefix(sender.name, title, sender.chatId, to, you);
    }
    return Object.isNull(message.teammateName) ? Resources.transcriptAssistantPrefix : Resources.formatParticipantLabel(message.teammateName);
  }

  private static addRecipient(recipients: Map<string, (string | null)[]>, messageId: string, name: string | null): void {
    const names = recipients.get(messageId) ?? [];
    if (!names.includes(name))
      names.unshift(name);
    recipients.set(messageId, names);
  }

  private static isPreviousReply(message: Message, reply: Message, sessionId: string, fork: ForkedSession | null, kind: string | undefined): boolean {
    return message.author === MessageAuthor.Provider && (Object.isNull(message.teammateId) || message.teammateId === reply.teammateId)
      && message.provenance?.requested.kind === kind
      && !Object.isNullOrUndefined(message.provenance?.nativeSessionId)
      && (Object.isNull(fork) ? message.provenance.nativeSessionId === sessionId
        : message.provenance.providerId === reply.provenance?.providerId && !Object.isNull(message.provenance.nativeTurnId)
          && (Object.isNull(fork.origin) ? message.teammateId === reply.teammateId : message.provenance.nativeSessionId === fork.origin));
  }
}
