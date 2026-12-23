/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IDocumentOptions, IWindowPartContext } from "@noldova/desktop.window";
import type { Chat, ChatSearchHit, PersonFlag, Teammate } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { ComposerSettings } from "../models/composer-settings";
import { MessageFocus } from "../models/message-focus";
import { SecondClick } from "../models/second-click";
import type { ChatStoreService } from "./chat-store.service";
import type { ComposerChoicesService } from "./composer-choices.service";
import { ComposerDefaultService } from "./composer-default.service";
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
    if (Object.isNull(conversation))
      return;
    ConversationActions.open(context, store, conversation, preview);
    await store.selectConversation(conversation.id);
    if (conversation.id === store.selectedConversationId())
      store.focusMessage(new MessageFocus(flag.chatId, flag.messageId, flag.messageSequence));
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
    return CommandTargetsService.of(context).startOneAtATime(() => ConversationActions.startNext(context, store, projectId, teammateId, report));
  }

  public static async startWith(context: IWindowPartContext, store: ChatStoreService, choices: ComposerChoicesService, projectId: string | null,
    teammate: Teammate, report?: (message: string) => void): Promise<Chat | null> {
    const created = await ConversationActions.start(context, store, projectId, teammate.id, report);
    if (Object.isNull(created))
      return null;
    const provider = store.providers().find(t => t.id === teammate.providerId);
    const kind = store.kinds()[0]?.id;
    const defaults = ComposerSettings.startingWith(store.defaultTeammate(), ComposerDefaultService.of(context).defaultChoice())
      ?? (Object.isUndefined(kind) ? null : new ComposerSettings(kind, null, null, null));
    if (!Object.isUndefined(provider))
      choices.remember(created.id, new ComposerSettings(provider.kind, teammate.model, teammate.effort, provider.id, teammate.id, teammate.speed));
    else if (!Object.isNull(defaults))
      choices.remember(created.id, defaults.withResponder(teammate.id));
    return created;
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

  private static async startNext(context: IWindowPartContext, store: ChatStoreService, projectId: string | null,
    teammateId: string | null, report: ((message: string) => void) | undefined): Promise<Chat | null> {
    const targets = CommandTargetsService.of(context);
    await store.waitForResponderWrites();
    const empty = await store.listEmptyConversations(projectId, report);
    if (Object.isNull(empty))
      return null;
    const candidates = store.conversationsOf(projectId).filter(t => empty.includes(t.id))
      .toSorted((a, b) => Number(targets.canFocusComposer(b.id)) - Number(targets.canFocusComposer(a.id)));
    let fresh: Chat | null = null;
    let hasTeammate = false;
    for (const candidate of candidates.filter(t => targets.isFresh(t.id))) {
      const members = await store.listMembers(candidate.id, report);
      if (Object.isNull(members))
        return null;
      if (targets.isFresh(candidate.id) && members.every(t => t.teammateId === teammateId)) {
        fresh = candidate;
        hasTeammate = members.length > 0;
        break;
      }
    }
    const chat = Object.isNull(fresh) ? await store.createConversation(null, projectId, teammateId, report) : await store.touchConversation(fresh.id, report);
    if (Object.isNull(chat))
      return null;
    if (!Object.isNull(fresh) && !Object.isNull(teammateId) && !hasTeammate) {
      if (!await store.addMember(chat.id, teammateId, report))
        return null;
      const kept = chat.responder;
      const starting = store.startingChoiceOf([teammateId], Object.isNull(kept) ? null : ComposerSettings.fromResponder(kept));
      if (!Object.isNull(starting))
        await store.setResponder(chat.id, starting.toResponder());
    }
    ConversationActions.open(context, store, chat);
    context.keepDocument(Resources.conversationDocumentName, chat.id);
    if (!Object.isNull(fresh))
      targets.focusComposer(chat.id);
    return chat;
  }
}
