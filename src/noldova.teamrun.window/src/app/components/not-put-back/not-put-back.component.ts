/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  type InputSignal,
  linkedSignal,
  output,
  type OutputEmitterRef,
  type Signal,
  signal,
  type WritableSignal
} from "@angular/core";
import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { ChatIdParams, EventName, MethodName, NotPutBackDoneParams, NotPutBackList, type NotPutBackNotice } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant, TooltipDirective } from "@noldova/ui.components.angular";

import { ChatAction } from "../../enums/chat-action";
import { TeammateStatus } from "../../enums/teammate-status";
import { FolderShowLabel } from "../../models/folder-show-label";
import { ChatStoreService } from "../../services/chat-store.service";
import { EngineResync } from "../../services/engine-resync";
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
  private readonly version: WritableSignal<number> = signal(0);
  private reading: number = 0;

  public readonly chatId: InputSignal<string | null> = input<string | null>(null);
  public readonly ended: OutputEmitterRef<void> = output<void>();
  public readonly isShown: Signal<boolean> = computed(() => this.notices().length > 0);

  protected readonly resources: typeof Resources = Resources;
  protected readonly forYou: TeammateStatus = TeammateStatus.ForYou;
  protected readonly showLabel: string = FolderShowLabel.ofFolder(navigator.platform);
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly notices: WritableSignal<readonly NotPutBackNotice[]> =
    linkedSignal({ source: () => this.chatId(), computation: (): readonly NotPutBackNotice[] => [] });

  public constructor() {
    const readAgain = (): void => this.version.update(t => t + 1);
    const releases = [
      ...[EventName.NotPutBackChanged, EventName.StateInvalidated].map(t => this.context.onEvent(Resources.formatQualifiedName(t), readAgain)),
      EngineResync.on(this.context, readAgain)
    ];
    inject(DestroyRef).onDestroy(() => {
      this.reading++;
      releases.forEach(t => t());
    });
    effect(() => {
      this.version();
      void this.readAsync(this.chatId());
    });
  }

  protected async showAsync(notice: NotPutBackNotice): Promise<void> {
    try {
      await this.context.showInFolderAsync(notice.path);
    }
    catch {
      this.store.reportFailure(ChatAction.ShowInFolder, notice.path, Resources.formatShowInFolderFailed(notice.folder), this.chatId());
      this.version.update(t => t + 1);
    }
  }

  protected async endAsync(notice: NotPutBackNotice): Promise<void> {
    this.ended.emit();
    try {
      await this.context.requestAsync(Resources.formatQualifiedName(MethodName.NotPutBackDone),
        new NotPutBackDoneParams(notice.identity, notice.folder, notice.path).toJson());
    }
    catch {
      this.store.reportFailure(ChatAction.EndNotPutBack, notice.path, Resources.notPutBackNotEnded, this.chatId());
    }
  }

  private async readAsync(chatId: string | null): Promise<void> {
    const reading = ++this.reading;
    const notices = Object.isNull(chatId) ? [] : await this.listAsync(chatId);
    if (reading === this.reading && !Object.isNull(notices))
      this.notices.set(notices);
  }

  private async listAsync(chatId: string): Promise<readonly NotPutBackNotice[] | null> {
    try {
      const list = await this.context.requestAsync(Resources.formatQualifiedName(MethodName.NotPutBackList), new ChatIdParams(chatId).toJson());
      return NotPutBackList.fromJson(list).notices;
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        return null;
      throw error;
    }
  }
}
