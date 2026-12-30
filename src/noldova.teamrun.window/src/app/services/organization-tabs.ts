/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createWatch, untracked, type Watch } from "@angular/core/primitives/signals";

import "@noldova/context.core";
import type { IDocumentOptions, IWindowPartContext } from "@noldova/desktop.window";
import { type Chat, type Organization, type OrganizationChat, OrganizationParent } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { OrganizationTab } from "../models/organization-tab";
import type { ChatStoreService } from "./chat-store.service";
import { OrganizationCatalog } from "./organization-catalog";
import { OrganizationTabChats } from "./organization-tab-chats";

export class OrganizationTabs {
  private static readonly followers: WeakMap<IWindowPartContext, OrganizationTabs> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly watch: Watch;
  private shown: ReadonlyMap<string, OrganizationTab> = new Map();

  private constructor(context: IWindowPartContext, store: ChatStoreService) {
    this.context = context;
    this.store = store;
    this.watch = createWatch(() => this.follow(), t => queueMicrotask(() => t.run()), false);
    this.watch.run();
  }

  public static register(context: IWindowPartContext, store: ChatStoreService): void {
    OrganizationTabChats.of(context, store).start();
    OrganizationTabs.followers.set(context, new OrganizationTabs(context, store));
  }

  public static release(context: IWindowPartContext): void {
    OrganizationTabs.followers.get(context)?.watch.destroy();
    OrganizationTabs.followers.delete(context);
    OrganizationTabChats.release(context);
  }

  public static titleOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): string {
    const tab = OrganizationTabs.tabOf(context, store, chat);
    return Object.isNull(tab) ? chat.title : tab.title;
  }

  public static placeOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): string {
    return OrganizationTabs.tabOf(context, store, chat)?.place ?? chat.title;
  }

  public static tooltipOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): string | null {
    return OrganizationTabs.tabOf(context, store, chat)?.tooltip ?? null;
  }

  public static optionsOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat, options: IDocumentOptions): IDocumentOptions {
    const tab = OrganizationTabs.tabOf(context, store, chat);
    return Object.isNull(tab) ? options : { ...options, imageGlyph: Resources.organizationViewIcon, tooltip: tab.tooltip };
  }

  private static tabOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): OrganizationTab | null {
    const own = chat.organizationChat;
    if (Object.isNull(own))
      return null;
    const chats = OrganizationTabChats.of(context, store);
    const teammate = chats.teammate(own.teammateId);
    const organization = OrganizationTabs.organizationOf(context, own);
    if (Object.isNull(teammate) || Object.isNull(organization))
      return null;
    const isNameShared = OrganizationTabs.openChats(context, store).some(t => !t.titleChosen && !Object.isNull(t.organizationChat)
      && t.organizationChat.organizationId !== own.organizationId && chats.teammate(t.organizationChat.teammateId)?.name === teammate.name
      && !Object.isNull(OrganizationTabs.organizationOf(context, t.organizationChat)));
    return OrganizationTab.of(chat, teammate, organization, isNameShared);
  }

  private static organizationOf(context: IWindowPartContext, chat: OrganizationChat): Organization | null {
    return OrganizationCatalog.of(context).organizations()
      .find(t => t.id === chat.organizationId && !Object.isNull(t.parentOf(OrganizationParent.teammate(chat.teammateId)))) ?? null;
  }

  private static openChats(context: IWindowPartContext, store: ChatStoreService): readonly Chat[] {
    return OrganizationTabChats.of(context, store).organizationChats().filter(t => OrganizationTabs.isOpen(context, t.id));
  }

  private static isOpen(context: IWindowPartContext, id: string): boolean {
    return !Object.isNull(context.documentGroupOf(Resources.conversationDocumentName, id)());
  }

  private follow(): void {
    const tabs = new Map<string, OrganizationTab>();
    for (const chat of OrganizationTabs.openChats(this.context, this.store)) {
      const tab = OrganizationTabs.tabOf(this.context, this.store, chat);
      if (!Object.isNull(tab))
        tabs.set(chat.id, tab);
    }
    const chats = OrganizationTabChats.of(this.context, this.store);
    const left = [...this.shown.keys()].filter(t => !tabs.has(t) && OrganizationTabs.isOpen(this.context, t)).flatMap(t => {
      const chat = chats.chat(t);
      return Object.isNull(chat) ? [] : [chat];
    });
    untracked(() => this.show(tabs, left));
  }

  private show(tabs: ReadonlyMap<string, OrganizationTab>, left: readonly Chat[]): void {
    const previous = this.shown;
    this.shown = tabs;
    for (const chat of left)
      this.context.updateDocument(Resources.conversationDocumentName, chat.id, { title: chat.title, imageGlyph: null, tooltip: null });
    for (const [id, tab] of tabs)
      if (!tab.equals(previous.get(id) ?? null))
        this.context.updateDocument(Resources.conversationDocumentName, id,
          { title: tab.title, imageGlyph: Resources.organizationViewIcon, tooltip: tab.tooltip });
  }
}
