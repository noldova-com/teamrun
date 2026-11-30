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

export class PanelPage {
  public readonly name: string;
  public readonly instance: string;
  private readonly titleOf: (store: ChatStoreService) => string;

  public constructor(name: string, instance: string, titleOf: (store: ChatStoreService) => string) {
    this.name = name;
    this.instance = instance;
    this.titleOf = titleOf;
  }

  public open(context: IWindowPartContext, store: ChatStoreService): void {
    context.openDocument(this.name, this.instance, this.titleOf(store));
  }

  public close(context: IWindowPartContext): void {
    context.closeDocument(this.name, this.instance);
  }
}
