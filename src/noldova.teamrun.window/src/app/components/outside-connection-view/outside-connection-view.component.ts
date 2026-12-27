/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, computed, inject, signal, type Signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { EventName, type OutsideConnection } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  ClipboardWriter,
  ConfigurationTableActionDirective,
  ConfigurationTableComponent,
  ConfigurationTableDirective,
  ConfigurationTableFillDirective,
  ConfigurationTableRowActionsComponent
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { CopiedMoment } from "../../models/copied-moment";
import { KeyringWait } from "../../models/keyring-wait";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";

@Component({
  selector: "nol-teamrun-outside-connection-view",
  imports: [ButtonComponent, ConfigurationTableActionDirective, ConfigurationTableComponent, ConfigurationTableDirective, ConfigurationTableFillDirective, ConfigurationTableRowActionsComponent],
  providers: [ChatStoreService.provider],
  templateUrl: "./outside-connection-view.component.html",
  styleUrls: ["../settings-view.css", "../failure-row.css", "./outside-connection-view.component.css"]
})
export class OutsideConnectionViewComponent {
  private readonly clock: ClockService = inject(ClockService);

  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly connection: WritableSignal<OutsideConnection | null> = signal(null);
  protected readonly isWaiting: WritableSignal<boolean> = signal(false);
  protected readonly current: Signal<OutsideConnection | null> = computed(() => this.isWaiting() ? null : this.connection());
  protected readonly reading: Signal<string> = computed(() =>
    this.isWaiting() ? KeyringWait.textOf(navigator.platform, Resources.readingOutside) : Resources.readingOutside);
  protected readonly shown: WritableSignal<boolean> = signal(false);
  protected readonly copied: CopiedMoment<string> = new CopiedMoment<string>(this.clock);
  protected readonly resetting: WritableSignal<boolean> = signal(false);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly readError: WritableSignal<string | null> = signal(null);
  protected readonly isReading: WritableSignal<boolean> = signal(false);
  protected readonly clipboard: ClipboardWriter | null = inject(ClipboardWriter, { optional: true });
  protected readonly setups: Signal<readonly { readonly title: string; readonly text: string }[]> = computed(() => {
    const url = this.current()?.url ?? null;
    return Object.isNull(url) ? [] : [{ title: Resources.outsideCodexSetup, text: Resources.formatCodexSetup(url) },
      { title: Resources.outsideClaudeSetup, text: Resources.formatClaudeSetup(url) }];
  });
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private reads: number = 0;
  private stopWaiting: () => void = () => undefined;

  public constructor() {
    const release = this.context.onEvent(Resources.formatQualifiedName(EventName.OutsideConnectionChanged), () => void this.read());
    inject(DestroyRef).onDestroy(() => {
      release();
      this.stopWaiting();
      this.copied.dispose();
    });
    void this.read();
  }

  protected stateOf(connection: OutsideConnection): string {
    return !connection.enabled ? Resources.outsideOff : connection.failure ?? Resources.outsideOn;
  }

  protected async copy(writer: ClipboardWriter, key: string, value: string): Promise<void> {
    if (await writer.writeTextAsync(value)) {
      this.copied.show(key);
      return;
    }
    this.error.set(Resources.copyFailed);
  }

  protected async reset(): Promise<void> {
    this.resetting.set(true);
    try {
      const connection = await this.store.resetOutsideToken();
      this.reads++;
      this.endRead();
      this.show(connection);
    }
    catch (error) {
      this.fail(error);
    }
    finally {
      this.resetting.set(false);
    }
  }

  protected async retry(): Promise<void> {
    if (!this.isReading())
      await this.read();
  }

  private fail(error: unknown): void {
    this.error.set(OutsideConnectionViewComponent.textOf(error));
  }

  private show(connection: OutsideConnection): void {
    if (connection.token !== this.connection()?.token) {
      this.shown.set(false);
      this.copied.clear();
    }
    this.connection.set(connection);
    this.readError.set(null);
  }

  private async read(): Promise<void> {
    this.reads++;
    const read = this.reads;
    this.startRead();
    const answer = await this.store.readOutsideConnection().then(t => (): void => this.show(t),
      (error: unknown) => (): void => this.readError.set(OutsideConnectionViewComponent.textOf(error)));
    if (read !== this.reads)
      return;
    this.endRead();
    answer();
  }

  private startRead(): void {
    if (this.isReading())
      return;
    this.isReading.set(true);
    this.stopWaiting();
    this.stopWaiting = this.clock.after(Resources.keyringWaitDelay, () => this.isWaiting.set(true));
  }

  private endRead(): void {
    this.stopWaiting();
    this.isWaiting.set(false);
    this.isReading.set(false);
  }

  private static textOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
