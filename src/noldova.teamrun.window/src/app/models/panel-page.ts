/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import type { ChatStoreService } from "../services/chat-store.service";
import type { PageTab } from "./page-tab";

export class PanelPage {
  private readonly tab: PageTab;
  private readonly titleOf: (store: ChatStoreService) => string;

  public constructor(tab: PageTab, titleOf: (store: ChatStoreService) => string) {
    this.tab = tab;
    this.titleOf = titleOf;
  }

  public open(context: IWindowPartContext, store: ChatStoreService): void {
    this.tab.open(context, this.titleOf(store));
  }

  public close(context: IWindowPartContext): void {
    context.closeDocument(this.tab.name, this.tab.instance);
  }
}
