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
import type { Chat } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { OrganizationTab } from "../models/organization-tab";
import type { ChatStoreService } from "./chat-store.service";
import { OrganizationCatalog } from "./organization-catalog";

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
    OrganizationTabs.followers.set(context, new OrganizationTabs(context, store));
  }

  public static release(context: IWindowPartContext): void {
    OrganizationTabs.followers.get(context)?.watch.destroy();
    OrganizationTabs.followers.delete(context);
  }

  public static titleOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): string {
    const tab = OrganizationTabs.tabOf(context, store, chat);
    return Object.isNull(tab) ? chat.title : tab.title;
  }

  public static optionsOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat, options: IDocumentOptions): IDocumentOptions {
    const tab = OrganizationTabs.tabOf(context, store, chat);
    return Object.isNull(tab) ? options : { ...options, imageGlyph: Resources.organizationViewIcon, tooltip: tab.tooltip };
  }

  private static tabOf(context: IWindowPartContext, store: ChatStoreService, chat: Chat): OrganizationTab | null {
    const own = chat.organizationChat;
    if (Object.isNull(own))
      return null;
    const teammate = store.teammate(own.teammateId);
    const organization = OrganizationCatalog.of(context).organizations().find(t => t.id === own.organizationId);
    if (Object.isNull(teammate) || Object.isUndefined(organization))
      return null;
    const isNameShared = OrganizationTabs.openChats(context, store).some(t => !t.titleChosen && !Object.isNull(t.organizationChat)
      && t.organizationChat.organizationId !== own.organizationId && store.teammate(t.organizationChat.teammateId)?.name === teammate.name);
    return OrganizationTab.of(chat, teammate, organization, isNameShared);
  }

  private static openChats(context: IWindowPartContext, store: ChatStoreService): readonly Chat[] {
    return store.everyOrganizationChat().filter(t => !Object.isNull(context.documentGroupOf(Resources.conversationDocumentName, t.id)()));
  }

  private follow(): void {
    if (!this.store.loaded())
      return;
    const tabs = new Map<string, OrganizationTab>();
    for (const chat of OrganizationTabs.openChats(this.context, this.store)) {
      const tab = OrganizationTabs.tabOf(this.context, this.store, chat);
      if (!Object.isNull(tab))
        tabs.set(chat.id, tab);
    }
    untracked(() => this.show(tabs));
  }

  private show(tabs: ReadonlyMap<string, OrganizationTab>): void {
    const previous = this.shown;
    this.shown = tabs;
    for (const [id, tab] of tabs)
      if (!tab.equals(previous.get(id) ?? null))
        this.context.updateDocument(Resources.conversationDocumentName, id,
          { title: tab.title, imageGlyph: Resources.organizationViewIcon, tooltip: tab.tooltip });
  }
}
