/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Injectable, Injector, inject } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, LinkGesture, WindowPartTokens } from "@noldova/desktop.window";
import { GitLinkReferences } from "@noldova/git.window";
import { type Message, WrittenImageReader } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { ChatAction } from "../enums/chat-action";
import { ImageOpenMode } from "../enums/image-open-mode";
import { ChatIds } from "../models/chat-ids";
import { ImageViewerData } from "../models/image-viewer-data";
import { ViewedImage } from "../models/viewed-image";
import { ImageDialogComponent } from "../components/image-dialog/image-dialog.component";
import { ChatStoreService } from "./chat-store.service";
import { ConversationActions } from "./conversation-actions";
import { ImageViewerService } from "./image-viewer.service";

@Injectable()
export class ReplyLinksService {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly viewer: ImageViewerService = inject(ImageViewerService);
  private readonly injector: Injector = inject(Injector);

  public static nameOf(path: string): string {
    const name = path.slice(Math.max(path.lastIndexOf(Resources.slash), path.lastIndexOf(Resources.backslash)) + 1);
    return name.length === 0 ? path : name;
  }

  public openLink(url: string, gesture: LinkGesture, folder: string | null = null): void {
    if (!Object.isNull(folder) && GitLinkReferences.opens(folder, url, this.injector))
      return;
    if (!url.startsWith(Resources.chatLinkPrefix)) {
      void this.context.openLinkAsync(url, { gesture });
      return;
    }
    const chatId = url.slice(Resources.chatLinkPrefix.length);
    const chat = this.store.conversation(chatId);
    if (Object.isNull(chat)) {
      if (ChatIds.of(chatId).found.some(([, id]) => id === chatId))
        this.context.openDocument(Resources.conversationDocumentName, chatId, Resources.untitledConversation, { breadcrumb: [] });
      return;
    }
    if (gesture === LinkGesture.Plain)
      ConversationActions.openClicked(this.context, this.store, chat);
    else
      ConversationActions.open(this.context, this.store, chat, false);
  }

  public showChatPage(conversationId: string): void {
    this.store.showChatPage(conversationId);
  }

  public openFile(target: string, message: Message, rootPath: string | null, images: readonly ViewedImage[] = []): void {
    const linked = Object.isNull(rootPath) || rootPath !== this.store.folderOf(message.chatId) ? []
      : new WrittenImageReader().markdownLinkImagePathsOf(message, rootPath).map(t => ViewedImage.written(message.chatId, message.id, t));
    this.openChatFile(target, message.chatId, rootPath, [...linked, ...images]);
  }

  public openChatFile(target: string, chatId: string, rootPath: string | null, images: readonly ViewedImage[] = []): void {
    const reader = new WrittenImageReader();
    const path = Object.isNull(rootPath) ? null : reader.linkedPathOf(target, rootPath);
    if (Object.isNull(rootPath) || Object.isNull(path)) {
      const local = reader.localPathOf(target);
      if (Object.isNull(local))
        this.store.reportFailure(ChatAction.OpenFile, target, Resources.formatLinkedFileRefused(ReplyLinksService.nameOf(target)), chatId);
      else
        void this.openLinkedFileAsync(local, chatId, Resources.imageExtensionPattern.test(local));
      return;
    }
    const viewed = images.filter((t, i, all) => all.findIndex(u => u.key === t.key) === i);
    const image = viewed.find(t => t.path === path);
    if (Object.isUndefined(image))
      void this.openLinkedFileAsync(path, chatId, false, true);
    else if (this.viewer.openMode() === ImageOpenMode.Tab)
      this.viewer.openTab(image);
    else
      ImageDialogComponent.open(this.dialogs, this.viewer, new ImageViewerData(image, viewed), null);
  }

  public showInFolder(path: string, chatId: string): void {
    void this.showInFolderAsync(path, chatId);
  }

  private async showInFolderAsync(path: string, chatId: string): Promise<void> {
    try {
      await this.context.showInFolderAsync((await this.store.locateLinkedFileAsync(chatId, path).catch(() => null))?.path ?? path);
    }
    catch {
      if (!this.store.isDeleted(chatId))
        this.store.reportFailure(ChatAction.ShowInFolder, path, Resources.formatShowInFolderFailed(ReplyLinksService.nameOf(path)), chatId);
    }
  }

  private async openLinkedFileAsync(path: string, chatId: string, isShownOnly: boolean = false, isInChat: boolean = false): Promise<void> {
    let tried: readonly string[] = [];
    try {
      if (isShownOnly || await this.store.isLinkedFolderAsync(chatId, path))
        await this.context.showInFolderAsync(path);
      else {
        const found = isInChat ? await this.store.locateLinkedFileAsync(chatId, path).catch((error: unknown) => {
          tried = this.store.chatPathsOf(chatId, ChatStoreService.missingPathsOf(error));
          return null;
        }) : null;
        const target = found?.path ?? path;
        if (!Object.isNull(found))
          tried = [target];
        await this.context.openFileAsync(target).catch(() => this.context.showInFolderAsync(target));
      }
    }
    catch {
      const name = ReplyLinksService.nameOf(path);
      if (!this.store.isDeleted(chatId))
        this.store.reportFailure(ChatAction.OpenFile, path, tried.length > 0 ? Resources.formatLinkedFileFailedAt(name, tried)
          : Resources.formatLinkedFileFailed(name), chatId);
    }
  }
}
