/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { Component, computed, DestroyRef, effect, inject, input, type InputSignal, type Signal, untracked } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Chat, DetailKind, type Message, MessageAuthor, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import {
  ButtonComponent, ButtonSize, ButtonVariant, type ILinkReferenceSource, type LinkOpenEvent, MarkdownLinkSchemes, type MentionCandidate, ToolCall,
    ToolCallComponent, ToolCallKind, ToolCallOutputState, ToolCallStatus, ToolCallViews, TooltipDirective
} from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { FileMenuComponent } from "../file-menu/file-menu.component";
import { KeepsTabDirective } from "../keeps-tab.directive";
import { OutputStartDirective } from "../output-start.directive";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { ChatLinks } from "../../models/chat-links";
import { ClippedNote } from "../../models/clipped-note";
import { CopiedPart } from "../../models/copied-part";
import { ChatDetails } from "../../services/chat-details";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ChatLinkReferences } from "../../services/chat-link-references";
import { MessageControlState } from "../../models/message-control-state";
import { OrganizationPlace } from "../../models/organization-place";
import type { WakeChat } from "../../models/wake-chat";
import type { WakeReceived } from "../../models/wake-received";
import type { WakeReply } from "../../models/wake-reply";
import { WakeTaskRow } from "../../models/wake-task-row";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClippedContentService } from "../../services/clipped-content.service";
import { ConversationActions } from "../../services/conversation-actions";
import { FormatterService } from "../../services/formatter.service";
import { ImageViewerService } from "../../services/image-viewer.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { ReplyLinksService } from "../../services/reply-links.service";
import { TeammateCandidates } from "../../services/teammate-candidates";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-wake-line",
  imports: [ButtonComponent, FileMenuComponent, KeepsTabDirective, MarkdownViewComponent, NgTemplateOutlet, OutputStartDirective, ToolCallComponent,
    TooltipDirective],
  providers: [ImageViewerService.provider, ReplyLinksService],
  templateUrl: "./wake-line.component.html",
  styleUrls: ["../column.css", "../note-line.css", "../fold-line.css", "../raw-output.css", "../thought-text.css", "./wake-line.component.css"],
  host: { "[class.nol-teamrun-wake-line-alone]": "alone()", "[class.nol-teamrun-column]": "alone()" }
})
export class WakeLineComponent implements ICopiedLine {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly clipped: ClippedContentService = ClippedContentService.of(this.context);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);

  private readonly fallback: MessageControlState = new MessageControlState();

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly received: InputSignal<WakeReceived> = input.required<WakeReceived>();
  public readonly state: InputSignal<MessageControlState | null> = input<MessageControlState | null>(null);
  public readonly alone: InputSignal<boolean> = input<boolean>(false);
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly folder: Signal<string | null> = computed(() => this.store.folderOf(this.message().chatId));
  protected readonly resources: typeof Resources = Resources;
  protected readonly compact: ButtonSize = ButtonSize.Compact;
  protected readonly textVariant: ButtonVariant = ButtonVariant.Text;
  protected readonly loading: ToolCallOutputState = ToolCallOutputState.Loading;
  protected readonly failed: ToolCallOutputState = ToolCallOutputState.Failed;
  protected readonly chatLinkSchemes: MarkdownLinkSchemes = new MarkdownLinkSchemes([Resources.chatLinkScheme]);
  private readonly fileReferences: Signal<ILinkReferenceSource | null> = computed(() => {
    const rootPath = this.folder();
    return Object.isNull(rootPath) ? null : new ChatFileReferences(this.store, this.message().chatId, rootPath);
  });
  protected readonly references: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.folder, this.fileReferences);
  protected readonly replyChatId: Signal<string> = computed(() => this.received().chatId ?? this.message().chatId);
  protected readonly replyFolder: Signal<string | null> = computed(() => this.store.folderOf(this.replyChatId()));
  private readonly replyFileReferences: Signal<ILinkReferenceSource | null> = computed(() => {
    const rootPath = this.replyFolder();
    return Object.isNull(rootPath) ? null : new ChatFileReferences(this.store, this.replyChatId(), rootPath);
  });
  protected readonly replyReferences: Signal<ILinkReferenceSource | null> = ChatLinkReferences.of(this.replyFolder, this.replyFileReferences);
  protected readonly taskRows: Signal<readonly WakeTaskRow[]> = computed(() => this.received().tasks.map((t, index) => {
    const label = Resources.formatTaskWakeLabel(t.kind, this.times.wakeTaskName(t, this.message().createdAt), t.ending, t.teammateName);
    const call = t.kind !== ProtocolResources.wakeCommandTask || Object.isNull(t.text) ? null
      : new ToolCall(`${this.message().id}:${index}`, label, ToolCallKind.RunCommand, ToolCallStatus.Succeeded, { output: t.text });
    return new WakeTaskRow(t, label, call);
  }));
  protected readonly chat: Signal<Chat | null> = computed(() => {
    const chatId = this.received().chatId;
    return Object.isNull(chatId) ? null : this.store.conversation(chatId);
  });
  protected readonly controls: Signal<MessageControlState> = computed(() => {
    const message = this.message();
    return this.state() ?? this.store.messageControlsOf(message.chatId, message.id) ?? this.fallback;
  });
  protected readonly endText: Signal<string | null> = computed(() => {
    const { chats, end, task } = this.received();
    if (chats.length > 0)
      return null;
    if (end === ProtocolResources.wakeChatDeletedEnd)
      return Resources.wakeChatDeletedText;
    if (end !== ProtocolResources.wakeLostEnd)
      return null;
    if (Object.isNull(task))
      return this.received().count === 1 ? Resources.wakeLostText : Resources.formatWakeLostReplies(this.received().count);
    return task.kind === ProtocolResources.wakeCommandTask ? Resources.wakeCommandLostText : Resources.wakeTaskLostText;
  });
  private readonly senderName: Signal<string | null> = computed(() => {
    const { end, replies } = this.received();
    if (replies.length > 0)
      return [...new Set(replies.map(t => t.name))].join(Resources.wakeNamesSeparator);
    return Object.isNull(end) ? this.message().sender?.name ?? Resources.wakeTeammateName : null;
  });
  private readonly saysFrom: Signal<boolean> = computed(() => this.alone() && !Object.isNull(this.senderName()));
  protected readonly goneChatLabel: Signal<string> = computed(() => this.saysFrom() ? Resources.sentChatGone : Resources.senderChatGone);
  protected readonly label: Signal<string> = computed(() => {
    const { chatId, chats } = this.received();
    const rows = this.taskRows();
    const [first] = rows;
    if (!Object.isUndefined(first))
      return rows.length === 1 ? first.label : Resources.formatTasksWakeLabel(rows.length, rows.filter(t => t.task.hasFailed).length,
        rows.filter(t => t.task.kind === ProtocolResources.wakeSubAgentTask).length, rows.filter(t => t.task.kind === ProtocolResources.wakeReminderTask).length);
    if (chats.length > 0)
      return Resources.formatNoReplyChats(chats.length);
    if (Object.isNull(chatId))
      return Resources.wakeOldTaskLabel;
    const name = this.senderName();
    if (Object.isNull(name))
      return Resources.wakeNoReplyName;
    return this.alone() ? Resources.formatReplyFrom(name) : name;
  });
  protected readonly isFromChat: Signal<boolean> = computed(() => !Object.isNull(this.received().chatId) && Object.isNull(this.received().task));
  protected readonly toggleLabel: Signal<string | null> = computed(() => {
    if (!this.isFromChat())
      return null;
    return Resources.formatSenderToggleLabel(this.chat()?.title ?? null);
  });
  protected readonly regionLabel: Signal<string> = computed(() => {
    const { end, task, tasks } = this.received();
    if (tasks.length > 1)
      return Resources.wakeTasksLabel;
    if (Object.isNull(task))
      return Object.isNull(end) ? Resources.wakeRepliesLabel : Resources.wakeNoReplyLabel;
    if (end === ProtocolResources.wakeLostEnd)
      return Resources.wakeTaskLostLabel;
    if (task.kind === ProtocolResources.wakeReminderTask)
      return Resources.wakeReminderLabel;
    return task.kind === ProtocolResources.wakeCommandTask ? Resources.wakeCommandOutputLabel : Resources.wakeSubAgentResultLabel;
  });
  protected readonly expandable: Signal<boolean> = computed(() => {
    const { chats, replies, tasks } = this.received();
    return replies.length > 0 || chats.length > 0 || !Object.isNull(this.endText()) || tasks.length > 1 || tasks.some(t => !String.isNullOrWhitespace(t.text));
  });
  protected readonly time: Signal<string> = computed(() => this.times.time(this.message().createdAt));
  protected readonly fullTime: Signal<string> = computed(() => this.times.dateTime(this.message().createdAt));
  protected readonly notes: Signal<readonly string[]> = computed(() => {
    const message = this.message();
    return message.author === MessageAuthor.User ? message.details.filter(t => t.kind === DetailKind.Note).map(t => t.text) : [];
  });
  protected readonly isOpen: Signal<boolean> = computed(() => this.controls().wakeChoice() ?? (this.isFromChat() && ChatDetails.otherChatsOpen()));
  private readonly cut: Signal<MessageDetail | null> = computed(() => {
    const detail = FormatterService.wakeDetailOf(this.message());
    return detail?.isPartial === true ? detail : null;
  });
  private readonly clips: Signal<ReadonlyMap<string, ClippedNote>> = computed(() => {
    const detail = this.cut();
    if (Object.isNull(detail))
      return new Map();
    const item = detail.toJson();
    return new Map(detail.clips.flatMap(t => [t.valueIn(item)].filter(u => Object.isString(u))
      .map(u => [u, new ClippedNote(detail.sequence, Resources.formatOutputShown(u.length, t.length))] as const)));
  });
  protected readonly otherCut: Signal<ClippedNote | null> = computed(() => {
    const detail = this.cut();
    const { replies } = this.received();
    if (Object.isNull(detail) || detail.cuts.length === 0 && (replies.length === 0 || replies.some(t => !Object.isNull(this.clipOf(t.text)))))
      return null;
    return new ClippedNote(detail.sequence, Resources.clippedWakeNote);
  });
  protected readonly mentions: Signal<readonly MentionCandidate[]> = computed(() =>
    new TeammateCandidates().of(this.store.teammates(), t => ({ unavailable: this.store.isTeammateUnavailable(t.id) })));
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const chat = this.chat();
    const place = !Object.isNull(chat) ? [CopiedPart.words(this.chatLabelOf(chat))]
      : Object.isNull(this.received().chatId) ? [] : [CopiedPart.words(this.goneChatLabel())];
    return [CopiedPart.words(this.label()), ...place, ...this.alone() ? [CopiedPart.words(Resources.timeJoint, this.time())] : [],
      ...this.isOpen() && this.expandable() ? this.copiedReplies() : [], ...this.notes().map(t => CopiedPart.block(t))];
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.clipped.release(this));
    effect(() => {
      const message = this.message();
      const isShown = this.isOpen() && this.expandable();
      const cut = this.cut();
      untracked(() => {
        this.clipped.holdChanges(this, isShown ? [message] : []);
        if (isShown && !Object.isNull(cut))
          this.clipped.loadNew(message, [cut.sequence]);
      });
    });
    effect(onCleanup => {
      const message = this.message();
      const controls = this.controls();
      controls.hasChanges;
      if (!Object.isNull(this.state()))
        return;
      const remember = (): void => untracked(() => this.store.rememberMessageControls(message.id, controls, message.chatId));
      remember();
      onCleanup(() => {
        if (untracked(() => controls.hasChanges))
          remember();
      });
    });
  }

  protected toggle(): void {
    this.controls().wakeChoice.set(!this.isOpen());
  }

  protected clipOf(text: string | null): ClippedNote | null {
    return Object.isNull(text) ? null : this.clips().get(text) ?? null;
  }

  protected restStateOf(clip: ClippedNote): ToolCallOutputState {
    return this.clipped.stateOf(this.message().id, [clip.sequence]);
  }

  protected loadRest(clip: ClippedNote): void {
    void this.clipped.loadAsync(this.message(), [clip.sequence]);
  }

  protected chatLabelOf(chat: Chat): string {
    const ids = this.store.teammates().filter(t => t.name === this.senderName()).map(t => t.id);
    return OrganizationPlace.labelOf(chat, ids, this.organizations.organizations(),
      t => this.saysFrom() ? Resources.formatSentChat(t) : Resources.formatSenderChat(t));
  }

  protected chatOf(chatId: string): Chat | null {
    return this.store.conversation(chatId);
  }

  protected noteOf(lost: WakeChat): string {
    return Resources.formatWakeChatNote(lost.count, lost.end === ProtocolResources.wakeChatDeletedEnd);
  }

  protected open(chat: Chat): void {
    ConversationActions.openClicked(this.context, this.store, chat);
  }

  protected keep(chat: Chat): void {
    ConversationActions.open(this.context, this.store, chat, false);
  }

  protected viewsOf(call: ToolCall): ToolCallViews {
    return ToolCallViews.empty.withExpanded(call, true).withAllLines(call);
  }

  protected linked(text: string): string {
    return ChatLinks.linkedWhole(text, t => this.store.conversation(t)?.title ?? null);
  }

  protected openLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.folder());
  }

  protected openFile(target: string): void {
    const message = this.message();
    this.links.openFile(target, message, this.store.folderOf(message.chatId));
  }

  protected openReplyLink(opened: LinkOpenEvent): void {
    this.links.openLink(opened.url, opened.gesture, this.replyFolder());
  }

  protected openReplyFile(target: string): void {
    this.links.openFile(target, this.message(), this.replyFolder());
  }

  private copiedReplies(): readonly CopiedPart[] {
    const text = this.endText();
    const rows = this.taskRows();
    const tasks = rows.length === 1 ? rows.flatMap(t => this.copiedTask(t))
      : rows.flatMap((t, index) => [CopiedPart.words(t.label), ...t.isOpenable && this.controls().wakeTasks().has(index) ? this.copiedTask(t) : []]);
    return [...Object.isNull(text) ? [] : [CopiedPart.block(text)],
      ...this.received().chats.map(t => CopiedPart.words(this.chatOf(t.chatId)?.title ?? Resources.wakeChatGone, Resources.copiedWordGap, this.noteOf(t))),
      ...tasks, ...this.received().replies.flatMap(t => [CopiedPart.block(this.headingOf(t)),
        ...String.isNullOrEmpty(t.body) ? [] : [CopiedPart.markdown(this.linked(t.body))], ...this.missingOf(t.text)]), ...Object.isNull(this.otherCut()) ? [] : [CopiedPart.missing]];
  }

  private copiedTask(row: WakeTaskRow): readonly CopiedPart[] {
    const words = !Object.isNull(row.call) ? CopiedPart.call(row.call)
      : [row.task.text].filter(t => !Object.isNull(t)).map(t => CopiedPart.markdown(this.linked(t)));
    return [...words, ...this.missingOf(row.task.text)];
  }

  private missingOf(text: string | null): readonly CopiedPart[] {
    return Object.isNull(this.clipOf(text)) ? [] : [CopiedPart.missing];
  }

  protected headingOf(reply: WakeReply): string {
    return Resources.formatWakeReplyHeading(reply.name, reply.status, reply.text, reply.ending);
  }
}
