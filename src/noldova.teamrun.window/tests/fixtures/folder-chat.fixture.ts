/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { ChatFolderAttachParams, ChatMissingFolders, MethodName } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class FolderChat {
  private main: string | null = null;
  private extras: readonly string[] = [];

  public get extraFolders(): readonly string[] {
    return this.extras;
  }

  public answerOn(context: FakeWindowPartContext, missing: readonly string[] = []): void {
    this.main = null;
    this.extras = [];
    context.answer(MethodName.ChatFolderAttach, t => {
      this.main = ChatFolderAttachParams.fromJson(t).folder;

      return this.chat();
    }).answer(MethodName.ChatFolderDetach, () => {
      this.main = null;

      return this.chat();
    }).answer(MethodName.ChatFolderAdd, t => {
      this.extras = [...this.extras, ChatFolderAttachParams.fromJson(t).folder];

      return this.chat();
    }).answer(MethodName.ChatFolderRemove, t => {
      const removed = ChatFolderAttachParams.fromJson(t).folder;
      this.extras = this.extras.filter(u => u !== removed);

      return this.chat();
    }).answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders(SampleData.conversation.id, this.extras.filter(t => missing.includes(t))).toJson());
  }

  private chat(): JsonValue {
    return SampleData.conversation.withExtraFolders(this.extras, SampleData.timestamp).withAttachedFolder(this.main, SampleData.timestamp).toJson();
  }
}
