/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";
import { PageTab } from "../models/page-tab";

export class PageTabs {
  public static readonly teammates: PageTab = new PageTab(Resources.teammatesDocumentName, Resources.teammatesDocumentInstance, Resources.teammatesViewIcon);
  public static readonly automations: PageTab =
    new PageTab(Resources.automationsDocumentName, Resources.automationsDocumentInstance, Resources.automationsViewIcon);
  public static readonly providers: PageTab = new PageTab(Resources.providersDocumentName, Resources.providersDocumentInstance, Resources.providersViewIcon);
  public static readonly archivedChats: PageTab =
    new PageTab(Resources.archivedChatsDocumentName, Resources.archivedChatsDocumentInstance, Resources.archivedChatsIcon);
  public static readonly mcpServers: PageTab =
    new PageTab(Resources.mcpServersDocumentName, Resources.mcpServersDocumentInstance, Resources.mcpServersViewIcon);
  public static readonly computerUseGrants: PageTab =
    new PageTab(Resources.computerUseGrantsDocumentName, Resources.computerUseGrantsDocumentInstance, Resources.computerUseGrantsViewIcon);
  public static readonly outsideSessions: PageTab = new PageTab(Resources.outsideDocumentName, Resources.outsideDocumentInstance, Resources.outsideViewIcon);
  public static readonly today: PageTab = new PageTab(Resources.todayDocumentName, Resources.todayDocumentInstance, Resources.todayIcon);
  private static readonly all: readonly PageTab[] = [PageTabs.teammates, PageTabs.automations, PageTabs.providers, PageTabs.archivedChats, PageTabs.mcpServers,
    PageTabs.computerUseGrants, PageTabs.outsideSessions, PageTabs.today];

  public static showIcons(context: IWindowPartContext): void {
    for (const page of PageTabs.all)
      page.showIcon(context);
  }
}
