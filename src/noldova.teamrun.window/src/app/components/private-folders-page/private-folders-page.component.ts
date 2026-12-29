/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, Injector, type Signal, signal, viewChild,
  type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { MethodName, type PrivateFolder, PrivateFoldersParams, PrivateFoldersPayload } from "@noldova/teamrun.protocol";
import { ButtonComponent, ButtonVariant } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConversationActions } from "../../services/conversation-actions";
import { EngineResync } from "../../services/engine-resync";
import { OrganizationStoreService } from "../../services/organization-store.service";

@Component({
  selector: "nol-teamrun-private-folders-page",
  imports: [ButtonComponent],
  templateUrl: "./private-folders-page.component.html",
  styleUrl: "./private-folders-page.component.css"
})
export class PrivateFoldersPageComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly injector: Injector = inject(Injector);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly add: Signal<ElementRef<HTMLElement> | undefined> = viewChild("add", { read: ElementRef });
  private readonly retry: Signal<ElementRef<HTMLElement> | undefined> = viewChild("retry", { read: ElementRef });
  private readonly leaving: AbortController = new AbortController();
  private reads: number = 0;

  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly list: WritableSignal<PrivateFoldersPayload | null> = signal(null);
  protected readonly problem: WritableSignal<string | null> = signal(null);
  protected readonly unread: WritableSignal<string | null> = signal(null);
  protected readonly isBusy: WritableSignal<boolean> = signal(false);
  protected readonly canRetry: Signal<boolean> = computed(() => !Object.isNull(this.unread()) || this.list()?.isReadable === false);

  public constructor() {
    const unsubscribe = EngineResync.on(this.context, () => void this.readAsync());
    window.addEventListener("focus", () => void this.readAsync(), { signal: this.leaving.signal });
    inject(DestroyRef).onDestroy(() => {
      this.leaving.abort();
      unsubscribe();
    });
    void this.readAsync();
  }

  protected nameOf(folder: string): string {
    return ConversationActions.folderNameOf(folder);
  }

  protected retryAsync(): Promise<void> {
    return this.changeAsync(() => Promise.resolve());
  }

  private async readAsync(): Promise<void> {
    const read = ++this.reads;
    try {
      const list = PrivateFoldersPayload.fromJson(await this.requestAsync(MethodName.PrivateFolderList, null));
      if (read !== this.reads)
        return;
      this.list.set(list);
      this.unread.set(null);
    }
    catch (error) {
      if (read === this.reads)
        this.unread.set(OrganizationStoreService.messageOf(error));
    }
  }

  protected addAsync(): Promise<void> {
    return this.changeAsync(async () => {
      const folder = await this.context.chooseFolderAsync();
      if (!Object.isNull(folder))
        await this.requestAsync(MethodName.PrivateFolderKeep, new PrivateFoldersParams([folder]).toJson());
    });
  }

  protected keepAsync(folder: PrivateFolder): Promise<void> {
    return this.changeAsync(() => this.requestAsync(MethodName.PrivateFolderKeep, PrivateFoldersParams.keeping(folder).toJson()));
  }

  protected freeAsync(folder: PrivateFolder): Promise<void> {
    return this.changeAsync(() => this.requestAsync(MethodName.PrivateFolderFree, folder.toJson()));
  }

  protected removeAsync(folder: PrivateFolder): Promise<void> {
    return this.changeAsync(() => this.requestAsync(MethodName.PrivateFolderRemove, folder.toJson()));
  }

  private async changeAsync(changeAsync: () => Promise<unknown>): Promise<void> {
    if (this.isBusy())
      return;
    this.isBusy.set(true);
    this.problem.set(null);
    try {
      await changeAsync();
    }
    catch (error) {
      this.problem.set(OrganizationStoreService.messageOf(error));
    }
    await this.readAsync();
    this.isBusy.set(false);
    if (!this.leaving.signal.aborted)
      afterNextRender(() => this.keepFocus(), { injector: this.injector });
  }

  private keepFocus(): void {
    if (!this.host.nativeElement.contains(document.activeElement))
      (this.add() ?? this.retry())?.nativeElement.focus();
  }

  private requestAsync(method: MethodName, parameters: JsonValue): Promise<JsonValue> {
    return this.context.requestAsync(Resources.formatQualifiedName(method), parameters);
  }
}
