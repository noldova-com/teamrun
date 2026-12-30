/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IDocumentOptions, IWindowPartContext } from "@noldova/desktop.window";
import type { Chat, ChatSearchHit, PersonFlag } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { MessageFocus } from "../models/message-focus";
import { SecondClick } from "../models/second-click";
import type { ChatStoreService } from "./chat-store.service";
import { CommandTargetsService } from "./command-targets.service";
import { OrganizationTabs } from "./organization-tabs";

export class ConversationActions {
  public static open(context: IWindowPartContext, store: ChatStoreService, conversation: Chat, preview: boolean = true): void {
    store.conversationOpening(conversation.id);
    ConversationActions.openTab(context, store, conversation, { preview });
  }

  public static openClicked(context: IWindowPartContext, store: ChatStoreService, conversation: Chat): void {
    SecondClick.watch(document, () => ConversationActions.open(context, store, conversation, false));
    ConversationActions.open(context, store, conversation);
  }

  public static openToday(context: IWindowPartContext): void {
    context.openDocument(Resources.todayDocumentName, Resources.todayDocumentInstance, Resources.todayTitle, { imageGlyph: Resources.todayIcon });
  }

  public static openArchive(context: IWindowPartContext): void {
    context.openDocument(Resources.archivedChatsDocumentName, Resources.archivedChatsDocumentInstance, Resources.archivedChatsTitle,
      { imageGlyph: Resources.archivedChatsIcon });
  }

  public static openTab(context: IWindowPartContext, store: ChatStoreService, chat: Chat, options: IDocumentOptions): void {
    context.openDocument(Resources.conversationDocumentName, chat.id, OrganizationTabs.titleOf(context, store, chat),
      OrganizationTabs.optionsOf(context, store, chat, { ...options, breadcrumb: ConversationActions.breadcrumbOf(store, chat.projectId, chat.attachedFolder) }));
  }

  public static async show(context: IWindowPartContext, store: ChatStoreService, hit: ChatSearchHit, text: string | null): Promise<void> {
    store.conversationOpening(hit.chatId);
    const chat = store.conversation(hit.chatId);
    if (Object.isNull(chat) || Object.isNull(chat.organizationChat))
      context.openDocument(Resources.conversationDocumentName, hit.chatId, hit.title, { breadcrumb: ConversationActions.breadcrumbOf(store, hit.projectId, null) });
    else
      ConversationActions.openTab(context, store, chat, {});
    await store.showMessage(hit, text);
  }

  public static async showFlagAsync(context: IWindowPartContext, store: ChatStoreService, flag: PersonFlag, preview: boolean = true): Promise<void> {
    const conversation = store.conversation(flag.chatId);
    if (!Object.isNull(conversation))
      await ConversationActions.openAtAsync(context, store, conversation, new MessageFocus(flag.chatId, flag.messageId, flag.messageSequence), preview);
  }

  public static titleOf(context: IWindowPartContext, store: ChatStoreService, chatId: string): string {
    const chat = store.conversation(chatId);
    return Object.isNull(chat) ? String.empty : OrganizationTabs.placeOf(context, store, chat);
  }

  public static tooltipOf(context: IWindowPartContext, store: ChatStoreService, chatId: string): string | null {
    const chat = store.conversation(chatId);
    return Object.isNull(chat) ? null : OrganizationTabs.tooltipOf(context, store, chat);
  }

  public static showReplyClicked(context: IWindowPartContext, store: ChatStoreService, chatId: string, messageId: string | null): void {
    SecondClick.watch(document, () => void ConversationActions.showReplyAsync(context, store, chatId, messageId, false));
    void ConversationActions.showReplyAsync(context, store, chatId, messageId);
  }

  public static async showReplyAsync(context: IWindowPartContext, store: ChatStoreService, chatId: string, messageId: string | null,
    preview: boolean = true): Promise<void> {
    const conversation = store.conversation(chatId);
    if (Object.isNull(conversation))
      return;
    store.leaveOrganization();
    if (Object.isNull(messageId)) {
      ConversationActions.open(context, store, conversation, preview);
      return;
    }
    const sequence = store.sequenceOfAsync(messageId);
    ConversationActions.open(context, store, conversation, preview);
    await ConversationActions.focusAsync(store, chatId, sequence.then(t => Object.isNull(t) ? null : new MessageFocus(chatId, messageId, t)));
  }

  public static async showNewestFlagAsync(context: IWindowPartContext, store: ChatStoreService, flags: readonly PersonFlag[],
    preview: boolean = true): Promise<void> {
    const newest = flags.at(-1);
    if (Object.isUndefined(newest))
      return;
    store.leaveOrganization();
    await ConversationActions.showFlagAsync(context, store, newest, preview);
  }

  public static start(context: IWindowPartContext, store: ChatStoreService, projectId: string | null,
    teammateId: string | null = null, report?: (message: string) => void): Promise<Chat | null> {
    return CommandTargetsService.of(context).startOneAtATime(() => ConversationActions.startNext(context, store, projectId, teammateId ?? store.lastUsedTeammate()?.id ?? null, report));
  }

  public static async openProject(context: IWindowPartContext, store: ChatStoreService, report?: (message: string) => void): Promise<void> {
    const folder = await context.chooseFolderAsync();
    if (!Object.isNull(folder))
      await store.openProject(folder, report);
  }

  public static async step(context: IWindowPartContext, store: ChatStoreService, offset: number): Promise<void> {
    const target = await store.stepConversation(offset);
    if (!Object.isNull(target))
      ConversationActions.open(context, store, target);
  }

  public static breadcrumbOf(store: ChatStoreService, projectId: string | null, attachedFolder: string | null): readonly string[] {
    if (Object.isNull(projectId))
      return Object.isNull(attachedFolder) ? [Resources.chatsTitle] : [Resources.chatsTitle, ConversationActions.folderNameOf(attachedFolder)];
    const project = store.projects().find(t => t.id === projectId);
    return Object.isUndefined(project) ? [] : [project.name];
  }

  public static placeOf(store: ChatStoreService, conversation: Chat | null): string | null {
    if (Object.isNull(conversation) || (Object.isNull(conversation.projectId) && Object.isNull(conversation.attachedFolder)))
      return null;
    return ConversationActions.breadcrumbOf(store, conversation.projectId, conversation.attachedFolder).at(-1) ?? null;
  }

  public static folderNameOf(folder: string): string {
    const name = folder.slice(Math.max(folder.lastIndexOf(Resources.slash), folder.lastIndexOf(Resources.backslash)) + 1);
    return String.isNullOrWhitespace(name) ? folder : name;
  }

  private static async openAtAsync(context: IWindowPartContext, store: ChatStoreService, conversation: Chat, focus: MessageFocus,
    preview: boolean): Promise<void> {
    ConversationActions.open(context, store, conversation, preview);
    await ConversationActions.focusAsync(store, conversation.id, Promise.resolve(focus));
  }

  private static async focusAsync(store: ChatStoreService, chatId: string, reading: Promise<MessageFocus | null>): Promise<void> {
    const [focus] = await Promise.all([reading, store.selectForMessage(chatId)]);
    if (!Object.isNull(focus) && chatId === store.selectedConversationId())
      store.focusMessage(focus);
  }

  private static async startNext(context: IWindowPartContext, store: ChatStoreService, projectId: string | null,
    teammateId: string | null, report: ((message: string) => void) | undefined): Promise<Chat | null> {
    const targets = CommandTargetsService.of(context);
    await store.waitForResponderWrites();
    const empty = await store.listEmptyConversations(projectId, report);
    if (Object.isNull(empty))
      return null;
    const candidates = store.conversationsOf(projectId).filter(t => empty.includes(t.id) && Object.isNull(t.inheritance))
      .toSorted((a, b) => Number(targets.canFocusComposer(b.id)) - Number(targets.canFocusComposer(a.id)));
    let fresh: Chat | null = null;
    for (const candidate of candidates.filter(t => targets.isFresh(t.id))) {
      const members = await store.listMembers(candidate.id, report);
      if (Object.isNull(members))
        return null;
      if (targets.isFresh(candidate.id) && members.every(t => t.teammateId === teammateId)) {
        fresh = candidate;
        break;
      }
    }
    const chat = Object.isNull(fresh) ? await store.createConversation(null, projectId, teammateId, report) : await store.touchConversation(fresh.id, report);
    if (Object.isNull(chat))
      return null;
    if (!Object.isNull(teammateId) && chat.responder?.teammateId !== teammateId && !await store.chooseResponder(chat.id, teammateId, report))
      return null;
    ConversationActions.open(context, store, chat);
    context.keepDocument(Resources.conversationDocumentName, chat.id);
    if (!Object.isNull(fresh))
      targets.focusComposer(chat.id);
    return chat;
  }
}
