/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Injector, runInInjectionContext, type Type } from "@angular/core";
import "@noldova/context.core";
import { ApprovalKind, DetailKind, type Message, WorkCheckState } from "@noldova/teamrun.protocol";
import { MessageAuthorKind, type MessageBlock, MessageSlot, MessageText } from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CopiedPart } from "../../models/copied-part";
import { NoteRows } from "../../models/note-rows";
import type { ReplySegment } from "../../models/reply-segment";
import type { RowPlace } from "../../models/row-place";
import type { SustainHandover } from "../../models/sustain-handover";
import type { ViewedImage } from "../../models/viewed-image";
import { WaitingNote } from "../../models/waiting-note";
import { Resources } from "../../../resources";
import type { CopiedLinesService } from "../../services/copied-lines.service";
import { FormatterService } from "../../services/formatter.service";
import { ActivityBlockComponent } from "../activity-block/activity-block.component";
import { CheckedCardComponent } from "../checked-card/checked-card.component";
import { EditedFilesComponent } from "../edited-files/edited-files.component";
import { PageCardComponent } from "../pages/page-card/page-card.component";
import { PlanCardComponent } from "../plan-card/plan-card.component";
import { ReplyLineComponent } from "../reply-line/reply-line.component";
import { SentMessageComponent } from "../sent-message/sent-message.component";
import { WaitingLineComponent } from "../waiting-line/waiting-line.component";
import { WakeLineComponent } from "../wake-line/wake-line.component";
import { PlacedMessageRow } from "./placed-message-row";

export class CopiedMessageRow extends PlacedMessageRow {
  private readonly lines: CopiedLinesService;
  private readonly injector: Injector;

  public constructor(message: Message, place: RowPlace, lines: CopiedLinesService, injector: Injector) {
    super(message, place);
    this.lines = lines;
    this.injector = injector;
  }

  public parts(): readonly CopiedPart[] {
    const slots = this.slots();
    const body = this.blocks().flatMap(t => this.partsOf(t, slots));
    const time = this.isInLine() || this.waitsForTurn() || this.isEmptyReply() ? [] : [CopiedPart.words(this.written.time(this.messageTime()))];
    const own = this.isOwnWords() ? [...this.header(), ...body, ...time] : [...this.header(), ...time, ...body];
    return [...this.earlierRows().flatMap(t => t.parts()), ...own, ...this.endNotes().map(t => CopiedPart.block(t))];
  }

  private earlierRows(): readonly CopiedMessageRow[] {
    return this.earlierSections().map((t, index) => this.rowOf(t.reply, this.place.ofSection(t, index === 0 ? this.groupBeforeSteer() : null)));
  }

  private rowOf(message: Message, place: RowPlace): CopiedMessageRow {
    return runInInjectionContext(this.injector, () => new CopiedMessageRow(message, place, this.lines, this.injector));
  }

  private header(): readonly CopiedPart[] {
    if (this.isInLine() || this.author().kind === MessageAuthorKind.Person)
      return [];
    const name = this.grouped() ? null : this.author().name;
    const work = this.hasNameWork() ? `${this.showsWorkDot() ? String.empty : Resources.timeJoint}${this.nameTexts().slice(0, 1).join()}` : null;
    return [name, this.senderLine(), work, this.waitsForTurn() ? Resources.waitingTurnWord : null, this.isOutside() ? Resources.outsideSenderChip : null,
      this.isUrgent() ? Resources.urgentChip : null, this.statusLabel()].filter(t => !Object.isNull(t)).map(t => CopiedPart.words(t));
  }

  private partsOf(block: MessageBlock, slots: ReadonlyMap<string, () => readonly CopiedPart[]>): readonly CopiedPart[] {
    if (block instanceof MessageText)
      return [CopiedPart.markdown(block.text)];
    return [block].filter(t => t instanceof MessageSlot).flatMap(t => slots.get(t.id)?.() ?? []);
  }

  private slots(): ReadonlyMap<string, () => readonly CopiedPart[]> {
    return new Map<string, () => readonly CopiedPart[]>([
      [Resources.wakeReceivedSlot, () => this.line(WakeLineComponent, [["message", this.message()], ["received", this.wakeReceived()], ["state", this.state()], ["alone", false]])],
      [Resources.outcomeSlot, () => CopiedMessageRow.wordsOf(this.outcome())],
      [Resources.returnNoteSlot, () => CopiedMessageRow.wordsOf(this.returnNote())],
      [Resources.resumeNoteSlot, () => CopiedMessageRow.wordsOf(this.resumeNote())],
      [Resources.sustainNoteSlot, () => this.sustained()],
      [Resources.liveStepSlot, () => this.liveLine()],
      [Resources.activitySlot, () => this.activityLine()],
      [Resources.attachedImagesSlot, () => this.isPerson() ? [] : this.attachedImages().map(t => CopiedPart.block(t.name))],
      [Resources.attachedFilesSlot, () => this.attachedFiles().map(t => CopiedPart.words(t.name, Resources.copiedWordGap, Resources.formatFileSize(t.size)))],
      [Resources.pagesSlot, () => this.pageCards().flatMap(t => this.line(PageCardComponent, [["chatId", this.message().chatId], ["pageId", t.pageId], ["page", t.page], ["byline", this.author().name]]))],
      [Resources.readingRestSlot, () => [CopiedPart.missing]],
      [Resources.clippedFilesSlot, () => [CopiedPart.missing]],
      [Resources.filesSlot, () => [...this.line(EditedFilesComponent, [["edits", this.edits()], ["fullEdits", this.openEdits()], ["rootPath", this.rootPath()],
        ["expansion", this.filesExpansion()], ["foldable", true]]), ...this.checked()]],
      [Resources.writtenImagesSlot, () => this.writtenImages().filter(t => !this.isNamedAbove(t)).map(t => CopiedPart.block(t.name))],
      ...this.keyedSlots()
    ]);
  }

  private keyedSlots(): readonly (readonly [string, () => readonly CopiedPart[]])[] {
    const plan = this.planSegment();
    return [
      ...this.sentMessages().map(t => [Resources.formatSentSlot(t.sequence), () => this.line(SentMessageComponent,
        [["message", this.message()], ["sent", t], ["state", this.state()]])] as const),
      ...this.noteLines().map(t => [Resources.formatNoteSlot(t.id), () => this.noted(t)] as const),
      ...this.activitySegments().map(t => [this.runSlotOf(t.key), () => this.ran(t)] as const),
      ...this.segments().filter(t => t.detail?.kind === DetailKind.Error).map(t => [this.errorSlotOf(t), () => this.failedWith(t)] as const),
      ...this.unsentMessages().map(t => [Resources.formatUnsentSlot(t.sequence), () => [CopiedPart.block(this.unsentTextOf(t))]] as const),
      ...[...this.generatedImages()].map(([key, image]) => [this.imageSlotOf(key), () => [CopiedPart.block(image.name)]] as const),
      ...this.missingImages().map(t => [this.imageSlotOf(t.key), () =>
        [CopiedPart.block(t.missing.text), ...CopiedMessageRow.wordsOf(t.missing.reason)]] as const),
      ...Object.isUndefined(plan) ? [] : [[this.planSlotOf(plan.key), () => this.line(PlanCardComponent, [["plan", this.plan()], ["open", this.isPlanOpen()]])] as const],
      ...this.clippedNotes().map(t => [this.clippedSlotOf(t.sequence), () =>
        [this.clippedImageAt(t.sequence)].map(u => Object.isNull(u) ? CopiedPart.missing : CopiedPart.block(u.name))] as const),
      ...this.approvalGroups().map(t => [this.approvalsSlotOf(t.key), () => this.askedFor(t.ids)] as const),
      ...this.requests().map(t => [Resources.formatRequestSlot(t.key), () => [CopiedPart.words(t.said)]] as const),
      ...this.steers().map(t => [Resources.formatSteerSlot(t.id), () => this.steeredBy(t)] as const)
    ];
  }

  private clippedImageAt(sequence: number): ViewedImage | null {
    const message = this.message();
    const image = message.details.find(t => t.sequence === sequence && this.formatter.isGeneratedImage(t));
    return Object.isUndefined(image) ? null : this.formatter.clippedImageOf(message, image, this.rootPath());
  }

  private line(type: Type<ICopiedLine>, inputs: readonly (readonly [string, unknown])[]): readonly CopiedPart[] {
    return this.lines.of(type, new Map(inputs));
  }

  private checked(): readonly CopiedPart[] {
    const reply = this.checkedReply();
    const work = Object.isUndefined(reply) ? null : this.checks.checkOf(reply.chatId, reply.id);
    if (Object.isNull(work))
      return [];
    return work.state === WorkCheckState.Accepted ? [CopiedPart.words(Resources.formatWorkAccepted(work.checker))]
      : this.line(CheckedCardComponent, [["work", work], ["time", this.written.time(work.at)], ["checkedAt", this.written.shortDateTime(work.at)],
        ["changes", this.checks.changesOf(work)], ["draft", this.checks.draftFor(work)]]);
  }

  private sustained(): readonly CopiedPart[] {
    return this.sustainNotes().flatMap(note => {
      if (!note.opens)
        return [CopiedPart.block(note.text)];
      const isOpen = this.isHandoverOpen(note.sequence);
      const shown = [CopiedPart.block(`${note.text} ${note.toggleOf(isOpen)}`)];
      return isOpen ? [...shown, ...note.about.map(t => CopiedPart.words(t)), ...CopiedMessageRow.handedOver(note.handover)] : shown;
    });
  }

  private liveLine(): readonly CopiedPart[] {
    const step = this.latestStep();
    return Object.isNull(step) ? [] : [CopiedPart.words(step.title), CopiedPart.words(this.liveWaiting() ?? Resources.liveStepRunningLabel)];
  }

  private activityLine(): readonly CopiedPart[] {
    return [CopiedPart.words(this.labelOf(this.lineHead(), this.lineFollowers(), this.groupLive()))];
  }

  private noted(note: Message): readonly CopiedPart[] {
    const waiting = WaitingNote.of(note);
    if (!Object.isNull(waiting))
      return this.line(WaitingLineComponent, [["note", waiting], ["noteId", note.id], ["historyChatId", this.message().chatId]]);
    return [NoteRows.noteOf(note)].filter(t => !Object.isNull(t)).map(t => CopiedPart.block(t.text));
  }

  private ran(segment: ReplySegment): readonly CopiedPart[] {
    const single = this.singleStepIn(segment.key);
    const ending = Object.isNull(single) || single.ending.length === 0 ? [] : [Resources.workSeparator, single.ending];
    const head = [CopiedPart.words(this.runSummaryOf(segment), ...ending), ...single?.isRunning === true ? [CopiedPart.words(Resources.workRunning)] : []];
    if (!this.isRunOpen(segment.key))
      return head;
    return [...head, ...this.line(ActivityBlockComponent, [["message", this.callSource()], ["entries", this.stepsIn(segment)], ["hasSummary", false],
      ["bodyOnly", !Object.isNull(single)], ["partial", false], ["headline", this.headlineOf(segment.key)], ["rootPath", this.rootPath()], ["teammates", this.store.teammates()],
      ["expansion", this.state().expansion], ["streaming", this.isActive() && this.isLiveRun(segment.key)], ["asking", this.isAsking()], ["askers", this.askers()],
      ["catalog", this.catalog()], ["asked", this.asked()], ["references", this.references()], ["chatTitleOf", this.chatTitleOf]])];
  }

  private failedWith(segment: ReplySegment): readonly CopiedPart[] {
    return [...CopiedMessageRow.wordsOf(this.usedUpNote(segment)), CopiedPart.block(this.errorTextOf(segment.requiredDetail))];
  }

  private askedFor(ids: readonly string[]): readonly CopiedPart[] {
    return this.store.approvalsOf(this.message().id).filter(t => ids.includes(t.id)).flatMap(t => t.kind === ApprovalKind.Question
      ? t.questions.map(u => CopiedPart.markdown(u.text)) : [CopiedPart.block(t.summary)]);
  }

  private steeredBy(steer: Message): readonly CopiedPart[] {
    const received = FormatterService.startedElsewhereOf(steer);
    if (Object.isNull(received))
      return this.rowOf(steer, this.place.ofSteer(this.message())).parts();
    return [this.steerRows()].filter(t => !Object.isNull(t)).flatMap(rows => received.replies.flatMap((reply, index) => this.line(ReplyLineComponent, [["message", steer],
      ["received", received], ["reply", reply], ["replyIndex", index], ["rows", rows], ["replyRow", this.message().sequence], ["counted", !this.fold().isLastTextOnly]])));
  }

  private static handedOver(handover: SustainHandover | null): readonly CopiedPart[] {
    return Object.isNull(handover) ? [] : [CopiedPart.words(Resources.sustainHandoverHeading), ...handover.carried.map(t => CopiedPart.words(t)),
      ...CopiedMessageRow.wordsOf(handover.reads)];
  }

  private static wordsOf(text: string | null): readonly CopiedPart[] {
    return Object.isNull(text) ? [] : [CopiedPart.block(text)];
  }
}
