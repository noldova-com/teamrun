/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, FileChangeReader, type FileChangeSummary, type FileEdit, type Message, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { ToolCallStatus } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { PageCardComponent } from "../components/pages/page-card/page-card.component";
import { SegmentKind } from "../enums/segment-kind";
import { ChatDetails } from "../services/chat-details";
import type { ChatStoreService } from "../services/chat-store.service";
import type { FormatterService } from "../services/formatter.service";
import { ReplyFacts } from "./reply-facts";
import type { ReplySegment } from "./reply-segment";
import { SentMessage } from "./sent-message";

export class ReplyReasons {
  private static readonly quietStatuses: ReadonlySet<MessageStatus> =
    new Set([MessageStatus.Pending, MessageStatus.Running, MessageStatus.Completed, MessageStatus.Cancelled]);
  private static readonly changes: FileChangeReader = new FileChangeReader();
  private readonly held: WeakMap<Message, ReplyFacts> = new WeakMap();

  public constructor(private readonly store: ChatStoreService, private readonly formatter: FormatterService) {
  }

  public leaves(reply: Message): boolean {
    if (this.needsPerson(reply))
      return true;
    const facts = this.factsOf(reply);
    const texts = ChatDetails.lastTextOnly() ? facts.texts : facts.texts.slice(-1);
    return !facts.answersChat && texts.some(t => !ChatDetails.isEmptyText(t));
  }

  public needsPerson(reply: Message): boolean {
    return !ReplyReasons.quietStatuses.has(reply.status) || this.store.hasAsked(reply) || this.store.steersOf(reply.id).some(t => ReplyReasons.isPersons(t))
      || this.factsOf(reply).showsSomething;
  }

  public steersOf(reply: Message): readonly Message[] {
    return this.store.steersOf(reply.id);
  }

  public hasResult(reply: Message): boolean {
    return this.factsOf(reply).texts.some(t => !ChatDetails.isEmptyText(t));
  }

  private factsOf(reply: Message): ReplyFacts {
    const known = this.held.get(reply);
    if (!Object.isUndefined(known))
      return known;
    const facts = this.read(reply);
    this.held.set(reply, facts);
    return facts;
  }

  private read(reply: Message): ReplyFacts {
    const segments = this.formatter.segments(reply);
    const isActive = this.formatter.isActive(reply);
    const texts = isActive ? [] : segments.filter(t => ReplyReasons.isText(t)).map(t => t.requiredDetail.text.trim());
    return new ReplyFacts(this.showsSomething(reply, segments, isActive), texts, reply.isAwaited || !Object.isNull(SentMessage.returnedBy(reply)));
  }

  private showsSomething(reply: Message, segments: readonly ReplySegment[], isActive: boolean): boolean {
    return reply.attachments.length > 0 || !Object.isNull(this.formatter.planOf(reply)?.text ?? null)
      || !isActive && this.formatter.unsentOf(reply, segments.flatMap(t => t.entries), this.store.teammates()).length > 0
      || segments.some(t => t.kind === SegmentKind.Image || t.kind === SegmentKind.Text && !ReplyReasons.isText(t))
      || this.formatter.callsOf(reply, segments.flatMap(t => t.entries)
        .filter(t => PageCardComponent.showsPage(t.detail.payload, t.detail.text, t.result?.text ?? null)), null)
        .some(t => t.status === ToolCallStatus.Succeeded);
  }

  public changedFilesOf(reply: Message): readonly (FileEdit | FileChangeSummary)[] {
    if (!this.changesOwnFiles(reply))
      return [];
    return reply.files?.filter(t => !t.isBackInPlace && (!t.commandOutput || ProtocolResources.writtenImagePathPattern.test(t.path))) ?? this.editsOf(reply);
  }

  public editsOf(reply: Message): readonly FileEdit[] {
    return ReplyReasons.changes.editedFilesOf(reply);
  }

  private changesOwnFiles(reply: Message): boolean {
    if (ReplyReasons.changes.editedFilesOf(reply.withDetails(reply.details.filter(t => this.formatter.isOwnFolderEvidence(t)))).length > 0)
      return true;
    const folder = this.store.folderOf(reply.chatId);
    const files = reply.files?.filter(t => !t.commandOutput && !t.isBackInPlace) ?? ReplyReasons.changes.editedFilesOf(reply);
    return files.some(t => [t.path, ...t.earlierPaths].some(u => ReplyReasons.isInside(folder, u)));
  }

  private static isInside(folder: string | null, path: string): boolean {
    const slashed = path.replaceAll(Resources.backslash, Resources.slash);
    if (!Resources.absolutePathPattern.test(slashed))
      return true;
    if (Object.isNull(folder))
      return false;
    const root = folder.replaceAll(Resources.backslash, Resources.slash).replace(Resources.lastSlashPattern, String.empty);
    return slashed.toLowerCase().startsWith(`${root}${Resources.slash}`.toLowerCase());
  }

  private static isPersons(steer: Message): boolean {
    return Object.isNull(steer.sender) || steer.sender.chatId === steer.chatId || steer.sender.outside;
  }

  private static isText(segment: ReplySegment): boolean {
    return segment.detail?.kind === DetailKind.Text;
  }
}
