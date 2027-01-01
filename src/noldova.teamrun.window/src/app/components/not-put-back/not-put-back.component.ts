/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, effect, inject, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";
import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { MethodName, NotPutBackDoneParams, type NotPutBackNotice } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { TeammateStatus } from "../../enums/teammate-status";
import { FolderShowLabel } from "../../models/folder-show-label";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { NotPutBackStoreService } from "../../services/not-put-back-store.service";
import { Resources } from "../../../resources";
import { TeammateStatusComponent } from "../teammate-status/teammate-status.component";

@Component({
  selector: "nol-teamrun-not-put-back",
  imports: [ButtonComponent, TeammateStatusComponent, TooltipDirective],
  templateUrl: "./not-put-back.component.html",
  styleUrls: ["../gutter-inset.css", "../person-flags/person-flags.component.css", "./not-put-back.component.css"]
})
export class NotPutBackComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly kept: NotPutBackStoreService = NotPutBackStoreService.of(this.context);
  private readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly folder: Signal<string | null> = computed(() => {
    const chatId = this.chatId();
    const chat = Object.isNull(chatId) ? null : this.store.conversation(chatId);
    if (Object.isNull(chat))
      return null;
    const organizationId = chat.organizationChat?.organizationId ?? chat.place?.organizationId;
    const organization = this.organizations.organizations().find(t => t.id === organizationId && Object.isNull(chat.projectId));
    return chat.attachedFolder ?? organization?.folder ?? this.store.folderOf(chat.id);
  });

  public readonly chatId: InputSignal<string | null> = input<string | null>(null);
  public readonly ended: OutputEmitterRef<void> = output<void>();
  public readonly isShown: Signal<boolean> = computed(() => this.notices().length > 0);

  protected readonly resources: typeof Resources = Resources;
  protected readonly forYou: TeammateStatus = TeammateStatus.ForYou;
  protected readonly showLabel: string = FolderShowLabel.ofFolder(navigator.platform);
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly notices: Signal<readonly NotPutBackNotice[]> = computed(() => this.kept.ofFolder(this.folder()));

  public constructor() {
    effect(() => {
      if (!Object.isNull(this.folder()))
        this.kept.read();
    });
  }

  protected press(event: KeyboardEvent, notice: NotPutBackNotice): void {
    if (!Resources.heldKeys.includes(event.key))
      return;
    event.preventDefault();
    if (!event.repeat)
      void this.showAsync(notice);
  }

  protected async showAsync(notice: NotPutBackNotice): Promise<void> {
    try {
      await this.context.showInFolderAsync(notice.path);
    }
    catch {
      const name = notice.isInPlace ? ConversationActions.folderNameOf(notice.path) : notice.folder;
      this.store.reportFailure(ChatAction.ShowInFolder, notice.path, Resources.formatShowInFolderFailed(name), this.chatId());
      this.kept.read();
    }
  }

  protected async endAsync(notice: NotPutBackNotice): Promise<void> {
    this.ended.emit();
    try {
      await this.context.requestAsync(Resources.formatQualifiedName(MethodName.NotPutBackDone),
        new NotPutBackDoneParams(notice.identity, notice.folder, notice.path, notice.version, notice.mark).toJson());
    }
    catch {
      this.store.reportFailure(ChatAction.EndNotPutBack, notice.path, Resources.notPutBackNotEnded, this.chatId());
    }
  }
}
