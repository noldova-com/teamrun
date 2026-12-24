/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, inject, input, type InputSignal, type Signal, signal, viewChild, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";
import { ContextMenuTriggerDirective, type LinkMenuEvent, MenuComponent, MenuItemComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { FileMenuTarget } from "../../models/file-menu-target";
import { FolderShowLabel } from "../../models/folder-show-label";
import { ChatFileReferences } from "../../services/chat-file-references";
import { ReplyLinksService } from "../../services/reply-links.service";

@Component({
  selector: "nol-teamrun-file-menu",
  imports: [ContextMenuTriggerDirective, MenuComponent, MenuItemComponent],
  templateUrl: "./file-menu.component.html"
})
export class FileMenuComponent {
  private readonly links: ReplyLinksService = inject(ReplyLinksService);
  private readonly trigger: Signal<ContextMenuTriggerDirective> = viewChild.required(ContextMenuTriggerDirective);

  public readonly message: InputSignal<Message> = input.required<Message>();
  public readonly rootPath: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly folderShowLabel: string = FolderShowLabel.of(navigator.platform);
  protected readonly target: WritableSignal<FileMenuTarget | null> = signal<FileMenuTarget | null>(null);

  public open(asked: LinkMenuEvent): void {
    const rootPath = this.rootPath();
    const element = asked.event.target;
    if (!asked.isReference || Object.isNull(rootPath) || !(element instanceof HTMLElement))
      return;
    const path = ChatFileReferences.pathOf(asked.url, rootPath);
    if (Object.isNull(path))
      return;
    this.target.set(new FileMenuTarget(asked.url, path));
    this.trigger().openAtPointer(asked.event, element);
  }

  protected openFile(target: FileMenuTarget): void {
    this.links.openFile(target.path, this.message(), this.rootPath());
  }

  protected showFile(target: FileMenuTarget): void {
    this.links.showInFolder(target.path, this.message().chatId);
  }
}
