/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { computed, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type LinkedFile, WrittenImageReader } from "@noldova/teamrun.protocol";
import { type ILinkReferenceSource, LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { FolderShowLabel } from "../models/folder-show-label";
import type { ChatStoreService } from "./chat-store.service";

export class ChatFileReferences implements ILinkReferenceSource {
  private static readonly state: LinkReferenceState = new LinkReferenceState(Resources.fileReferenceKind,
    new LinkReferenceColor(Resources.fileReferenceLightColor, Resources.fileReferenceLightBackground),
    new LinkReferenceColor(Resources.fileReferenceDarkColor, Resources.fileReferenceDarkBackground));
  private static readonly icon: LinkReferenceImage = new LinkReferenceImage(Resources.fileReferenceIcon);
  private static readonly folderLabel: string = FolderShowLabel.of(navigator.platform);
  private readonly store: ChatStoreService;
  private readonly chatId: string;
  private readonly rootPath: string;
  private readonly found: Map<string, WritableSignal<LinkReference | null>> = new Map();

  public constructor(store: ChatStoreService, chatId: string, rootPath: string) {
    this.store = store;
    this.chatId = chatId;
    this.rootPath = rootPath;
  }

  public static of(store: ChatStoreService, chatId: Signal<string>, rootPath: Signal<string | null>, ...renewals: readonly Signal<boolean>[]): Signal<ILinkReferenceSource | null> {
    const linkedFolders = computed(() => store.linkedFoldersKeyOf(chatId()));
    return computed(() => {
      const root = rootPath();
      linkedFolders();
      renewals.forEach(t => t());
      return Object.isNull(root) ? null : new ChatFileReferences(store, chatId(), root);
    });
  }

  public static pathOf(url: string, rootPath: string): string | null {
    const target = ChatFileReferences.decodedOf(Resources.fileUrlPattern.test(url) && URL.canParse(url) ? new URL(url).pathname : url);
    if (Object.isNull(target))
      return null;
    const reader = new WrittenImageReader();
    const linked = reader.linkedPathOf(target, rootPath);
    return Object.isNull(linked) ? reader.localPathOf(target) : linked;
  }

  public find(url: string): Signal<LinkReference | null> | null {
    const path = ChatFileReferences.pathOf(url, this.rootPath);
    if (Object.isNull(path))
      return null;
    const key = JSON.stringify([this.store.linkedFoldersKeyOf(this.chatId), url]);
    const known = this.found.get(key);
    if (!Object.isUndefined(known))
      return known;
    const reference = signal<LinkReference | null>(null);
    this.found.set(key, reference);
    void this.store.readLinkedFileAsync(this.chatId, path).then(t => reference.set(Object.isNull(t) ? null : ChatFileReferences.referenceOf(t, url)));
    return reference;
  }

  private static referenceOf(file: LinkedFile, url: string): LinkReference {
    const isAtTop = file.folder.length === 0;
    const folder = file.path.slice(0, Math.max(file.path.lastIndexOf(Resources.slash), file.path.lastIndexOf(Resources.backslash)));
    const locationHref = isAtTop || folder.includes(Resources.fileReferenceEscape) ? null : folder;
    return new LinkReference(isAtTop ? file.name : file.folder, Resources.fileReferenceKind, ChatFileReferences.icon, {
      state: ChatFileReferences.state, title: isAtTop ? null : file.name, location: isAtTop ? null : file.folder, time: new Date(file.changedAt),
      excerpt: Object.isNull(file.lines) ? null : file.lines.replace(Resources.leadingBlankLinesPattern, String.empty), itemHref: url, locationHref,
      locationTooltip: Object.isNull(locationHref) ? null : ChatFileReferences.folderLabel
    });
  }

  private static decodedOf(text: string): string | null {
    try {
      return decodeURIComponent(text);
    }
    catch {
      return null;
    }
  }
}
