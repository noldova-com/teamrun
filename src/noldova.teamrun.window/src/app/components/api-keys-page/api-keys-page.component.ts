/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type Signal, type WritableSignal, computed, inject, signal } from "@angular/core";

import "@noldova/context.core";
import { type ApiKey, ApiKeyVendor } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  DialogService,
  IconButtonComponent,
  SelectComponent,
  SelectOption,
  TextFieldComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ConfirmRequest } from "../../models/confirm-request";
import { KeyringWait } from "../../models/keyring-wait";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-api-keys-page",
  imports: [ButtonComponent, IconButtonComponent, SelectComponent, TextFieldComponent, TooltipDirective],
  providers: [ChatStoreService.provider],
  templateUrl: "./api-keys-page.component.html",
  styleUrls: ["../failure-row.css", "./api-keys-page.component.css"]
})
export class ApiKeysPageComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly offered: Signal<readonly ApiKeyVendor[]> = computed(() => {
    const kinds = this.store.kinds();
    return Object.values(ApiKeyVendor).filter(t => kinds.some(u => u.apiKeyVendors.includes(t)));
  });
  protected readonly vendorOptions: Signal<readonly SelectOption[]> = computed(() => this.offered()
    .map(t => new SelectOption(t, Resources.apiKeyVendorNames[t])));
  private readonly chosen: WritableSignal<ApiKeyVendor | null> = signal(null);
  protected readonly vendor: Signal<ApiKeyVendor | null> = computed(() => {
    const chosen = this.chosen();
    const offered = this.offered();
    if (!Object.isNull(chosen) && offered.includes(chosen))
      return chosen;
    const first = offered.at(0);
    return Object.isUndefined(first) ? null : first;
  });
  protected readonly vendorValue: Signal<string> = computed(() => {
    const vendor = this.vendor();
    return Object.isNull(vendor) ? String.empty : vendor;
  });
  protected readonly label: WritableSignal<string> = signal(String.empty);
  protected readonly value: WritableSignal<string> = signal(String.empty);
  protected readonly renaming: WritableSignal<string | null> = signal(null);
  protected readonly renamed: WritableSignal<string> = signal(String.empty);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly readError: WritableSignal<string | null> = signal(null);
  protected readonly reading: WritableSignal<boolean> = signal(false);
  protected readonly waiting: WritableSignal<string> = signal(String.empty);
  private readonly clock: ClockService = inject(ClockService);
  private readonly dialogs: DialogService = inject(DialogService);
  private stopWaiting: () => void = () => undefined;
  protected readonly canAdd: Signal<boolean> = computed(() => !String.isNullOrWhitespace(this.label()) && !String.isNullOrWhitespace(this.value())
    && !Object.isNull(this.vendor()) && !this.store.isBusy());
  protected readonly hasKeys: Signal<boolean> = computed(() => {
    const keys = this.store.apiKeys();
    return !Object.isNull(keys) && keys.length > 0;
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWaiting());
    void this.list();
  }

  protected describe(key: ApiKey): string {
    if (Object.isNull(key.vendor))
      return Resources.apiKeyVendorDropped;
    const names = this.usersOf(key);
    return Resources.formatApiKeyDescription(Resources.apiKeyVendorNames[key.vendor],
      names.length === 0 ? Resources.apiKeyUnused : Resources.formatApiKeyUsedBy(names));
  }

  protected chooseVendor(id: string): void {
    const vendor = Object.values(ApiKeyVendor).find(t => t === id);
    this.chosen.set(Object.isUndefined(vendor) ? null : vendor);
  }

  protected edit(target: WritableSignal<string>, event: Event): void {
    if (event.target instanceof HTMLInputElement)
      target.set(event.target.value);
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const vendor = this.vendor();
    if (!this.canAdd() || Object.isNull(vendor))
      return;
    this.error.set(null);
    if (await this.waitForKeyring(this.store.createApiKey(vendor, this.label().trim(), this.value().trim(), t => this.error.set(t)),
      Resources.apiKeySaving)) {
      this.label.set(String.empty);
      this.value.set(String.empty);
    }
  }

  protected startRename(key: ApiKey): void {
    this.renamed.set(key.label);
    this.renaming.set(key.id);
  }

  protected cancelRename(): void {
    this.renaming.set(null);
  }

  protected async saveRename(key: ApiKey, event: Event): Promise<void> {
    event.preventDefault();
    const label = this.renamed().trim();
    if (String.isNullOrWhitespace(label) || this.store.isBusy())
      return;
    if (label === key.label || await this.store.renameApiKey(key.id, label, t => this.error.set(t)))
      this.renaming.set(null);
  }

  protected remove(key: ApiKey): void {
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.removeApiKeyTitle, Resources.formatRemoveApiKey(key.label, this.usersOf(key)),
      Resources.removeLabel, null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.waitForKeyring(this.store.removeApiKey(key.id, t => this.error.set(t)), Resources.apiKeyRemoving);
    });
  }

  private usersOf(key: ApiKey): readonly string[] {
    return this.store.providers().filter(t => t.apiKeyId === key.id).map(t => t.label);
  }

  protected async retry(): Promise<void> {
    await this.list();
  }

  private async waitForKeyring<T>(work: Promise<T>, doing: string): Promise<T> {
    this.stopWaiting = this.clock.after(Resources.keyringWaitDelay, () => this.waiting.set(KeyringWait.textOf(navigator.platform, doing)));
    try {
      return await work;
    }
    finally {
      this.stopWaiting();
      this.waiting.set(String.empty);
    }
  }

  private async list(): Promise<void> {
    this.reading.set(true);
    this.readError.set(await this.store.listApiKeys().then(() => null, (error: unknown) => OrganizationStoreService.messageOf(error)));
    this.reading.set(false);
  }
}
