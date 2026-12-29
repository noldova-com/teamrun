/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CommandRun, NotificationAction, NotificationPost, NotificationSeverity, QualifiedName } from "@noldova/desktop.protocol";
import type { IWindowPartContext } from "@noldova/desktop.window";
import type { Chat, ChatWork } from "@noldova/teamrun.protocol";
import type { DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { ConfirmDialogComponent } from "../components/confirm-dialog/confirm-dialog.component";
import { ConfirmRequest } from "../models/confirm-request";
import type { ChatStoreService } from "./chat-store.service";
import type { TimeFormatService } from "./time-format.service";

export class ChatArchiving {
  private readonly context: IWindowPartContext;
  private readonly store: ChatStoreService;
  private readonly dialogs: DialogService;
  private readonly times: TimeFormatService;

  public constructor(context: IWindowPartContext, store: ChatStoreService, dialogs: DialogService, times: TimeFormatService) {
    this.context = context;
    this.store = store;
    this.dialogs = dialogs;
    this.times = times;
  }

  public async archiveAsync(conversation: Chat): Promise<boolean> {
    const work = await this.store.readWorkAsync(conversation.id);
    if (Object.isNull(work) || (!work.isEmpty && !await this.confirmAsync(conversation, work)))
      return false;
    const isArchived = await this.store.archiveConversation(conversation.id, !work.isEmpty);
    if (Object.isNull(isArchived))
      return await this.archiveAsync(conversation);
    if (!isArchived)
      return false;
    this.context.closeDocument(Resources.conversationDocumentName, conversation.id);
    this.offerUndo(conversation);
    return true;
  }

  private offerUndo(conversation: Chat): void {
    const undo = new CommandRun(QualifiedName.parse(Resources.undoArchiveCommand), { [Resources.chatIdArgument]: conversation.id });
    this.context.showMomentaryNotification(new NotificationPost(QualifiedName.parse(Resources.chatArchivedNotice), conversation.id,
      Resources.formatArchived(conversation.title), null, NotificationSeverity.Info, null, [new NotificationAction(Resources.undoLabel, undo)], null));
  }

  private confirmAsync(conversation: Chat, work: ChatWork): Promise<boolean> {
    const reminder = Object.isNull(work.reminderAt) ? null : this.times.upcoming(work.reminderAt, Date.now());
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.formatArchiveTitle(conversation.title),
      Resources.formatArchiveWork(work, reminder), Resources.archiveAnywayLabel));
    return new Promise(resolve => {
      let isConfirmed = false;
      dialog.componentInstance?.answered.subscribe(t => {
        isConfirmed = t;
        dialog.close();
      });
      dialog.closed.subscribe(() => resolve(isConfirmed));
    });
  }
}
