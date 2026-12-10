/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, type WritableSignal, computed, inject, signal } from "@angular/core";

import "@noldova/context.core";
import { type ApiKey, ApiKeyVendor } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  IconButtonComponent,
  SelectComponent,
  SelectOption,
  TextFieldComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatStoreService } from "../../services/chat-store.service";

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
  protected readonly vendorOptions: readonly SelectOption[] = Object.values(ApiKeyVendor)
    .map(t => new SelectOption(t, Resources.apiKeyVendorNames.get(t) ?? t));
  protected readonly vendor: WritableSignal<ApiKeyVendor> = signal(ApiKeyVendor.Anthropic);
  protected readonly label: WritableSignal<string> = signal(String.empty);
  protected readonly value: WritableSignal<string> = signal(String.empty);
  protected readonly renaming: WritableSignal<string | null> = signal(null);
  protected readonly renamed: WritableSignal<string> = signal(String.empty);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly readError: WritableSignal<string | null> = signal(null);
  protected readonly reading: WritableSignal<boolean> = signal(false);
  protected readonly canAdd: Signal<boolean> = computed(() => !String.isNullOrWhitespace(this.label()) && !String.isNullOrWhitespace(this.value())
    && !this.store.isBusy());
  protected readonly hasKeys: Signal<boolean> = computed(() => {
    const keys = this.store.apiKeys();
    return !Object.isNull(keys) && keys.length > 0;
  });
  private reads: number = 0;

  public constructor() {
    void this.list();
  }

  protected describe(key: ApiKey): string {
    const names = this.store.providers().filter(t => t.apiKeyId === key.id).map(t => t.label);
    return Resources.formatApiKeyDescription(Resources.apiKeyVendorNames.get(key.vendor) ?? key.vendor,
      names.length === 0 ? Resources.apiKeyUnused : Resources.formatApiKeyUsedBy(names));
  }

  protected chooseVendor(id: string): void {
    this.vendor.set(Object.values(ApiKeyVendor).find(t => t === id) ?? ApiKeyVendor.Anthropic);
  }

  protected edit(target: WritableSignal<string>, event: Event): void {
    if (event.target instanceof HTMLInputElement)
      target.set(event.target.value);
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.canAdd())
      return;
    this.error.set(null);
    if (await this.store.createApiKey(this.vendor(), this.label().trim(), this.value().trim(), t => this.error.set(t))) {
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

  protected async remove(key: ApiKey): Promise<void> {
    await this.store.removeApiKey(key.id, t => this.error.set(t));
  }

  protected async retry(): Promise<void> {
    if (!this.reading())
      await this.list();
  }

  private async list(): Promise<void> {
    this.reads++;
    const read = this.reads;
    this.reading.set(true);
    const answer = await this.store.listApiKeys().then(
      () => (): void => this.readError.set(null),
      (error: unknown) => (): void => this.readError.set(error instanceof Error ? error.message : String(error)));
    if (read !== this.reads)
      return;
    this.reading.set(false);
    answer();
  }
}
