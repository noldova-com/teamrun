/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, effect, ElementRef, inject, Injector, signal, untracked, type WritableSignal }
  from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type Provider, type Teammate, TeammateName } from "@noldova/teamrun.protocol";
import {
  AvatarComponent,
  AvatarSize,
  ButtonComponent,
  ButtonVariant,
  ConfigurationTableActionDirective,
  ConfigurationTableComponent,
  ConfigurationTableDirective,
  ConfigurationTableFillDirective,
  ConfigurationTableRowActionsComponent,
  ConfigurationTableShareDirective,
  DialogService,
  IconButtonComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { CatalogReads } from "../../models/catalog-reads";
import { ConfirmRequest } from "../../models/confirm-request";
import { FocusAfterDelete } from "../../models/focus-after-delete";
import { ModelCatalog } from "../../models/model-catalog";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { EngineResync } from "../../services/engine-resync";
import { FormatterService } from "../../services/formatter.service";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";

@Component({
  selector: "nol-teamrun-teammates-view",
  imports: [AvatarComponent, ButtonComponent, ConfigurationTableActionDirective, ConfigurationTableComponent, ConfigurationTableDirective,
    ConfigurationTableFillDirective, ConfigurationTableRowActionsComponent, ConfigurationTableShareDirective, IconButtonComponent, TooltipDirective],
  providers: [ChatStoreService.provider],
  templateUrl: "./teammates-view.component.html",
  styleUrls: ["../settings-view.css", "../failure-row.css"]
})
export class TeammatesViewComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly small: AvatarSize = AvatarSize.Small;
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly error: WritableSignal<string | null> = signal(null);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly injector: Injector = inject(Injector);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly catalogs: WritableSignal<ReadonlyMap<string, ModelCatalog>> = signal(new Map());
  private readonly catalogReads: CatalogReads = new CatalogReads();
  private readonly report: (message: string) => void = t => this.error.set(t);

  public constructor() {
    const resynced: WritableSignal<number> = signal(0);
    const unwatchResync = EngineResync.on(this.context, () => resynced.update(u => u + 1));
    inject(DestroyRef).onDestroy(() => {
      unwatchResync();
      this.catalogReads.release();
    });
    effect(() => {
      resynced();
      const providers = this.store.providers();
      const chosen = new Set(this.store.teammates().filter(t => !Object.isNull(t.model) || !Object.isNull(t.effort)).map(t => t.providerId));
      untracked(() => {
        for (const provider of providers.filter(t => chosen.has(t.id)))
          this.catalogReads.follow(provider.id, this.store.modelCatalogs.load(provider.kind, provider.id), t => this.catalogs.update(u => new Map(u).set(provider.id, t)));
      });
    });
  }

  protected initials(teammate: Teammate): string {
    return TeammateName.initials(teammate.name);
  }

  protected connection(teammate: Teammate): string {
    const provider = this.store.providers().find(t => t.id === teammate.providerId);
    if (Object.isUndefined(provider))
      return Resources.unavailableTeammateLabel;
    return this.connectionName(provider.kind, provider);
  }

  protected questionUsageOf(teammate: Teammate): string | null {
    return Object.isNull(teammate.askUsage) ? null : this.usage.questionUsage(teammate.askUsage);
  }

  protected usedUpOf(teammate: Teammate): string | null {
    const usage = this.store.planUsageOfProvider(teammate.providerId, teammate.model);
    return this.usage.usedUpLabel(usage, this.store.poolNameOf(usage));
  }

  protected summary(teammate: Teammate): string {
    const provider = this.store.providers().find(t => t.id === teammate.providerId);
    const connection = Object.isUndefined(provider) ? Resources.unavailableTeammateLabel : this.formatter.providerLine(provider.kind, provider, this.store.kinds());
    return [teammate.name, connection, this.model(teammate), this.effortName(teammate)].join(Resources.titleSeparator);
  }

  protected effortName(teammate: Teammate): string {
    return ModelCatalog.effortNameIn(this.catalogs().get(teammate.providerId), teammate.model, teammate.effort);
  }

  protected modelName(teammate: Teammate): string {
    return this.formatter.teammateModel(teammate, this.store.providers(), this.store.kinds(), this.catalogs().get(teammate.providerId));
  }

  protected unlisted(teammate: Teammate): boolean {
    const catalog = this.catalogs().get(teammate.providerId);
    return !Object.isNull(teammate.model) && !Object.isUndefined(catalog) && catalog.knowsModels && Object.isNull(catalog.resolveModel(teammate.model));
  }

  private model(teammate: Teammate): string {
    return this.unlisted(teammate) ? Resources.formatUnlisted(this.modelName(teammate)) : this.modelName(teammate);
  }

  protected edit(teammate: Teammate | null): void {
    const dialog = this.dialogs.open(TeammateDialogComponent, ".nol-teamrun-teammate-name");
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("teammate", teammate);
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected async startChat(teammate: Teammate): Promise<void> {
    await ConversationActions.start(this.context, this.store, this.store.selectedProjectId(), teammate.id, this.report);
  }

  protected remove(teammate: Teammate): void {
    const control = document.activeElement;
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.deleteTeammateLabel, Resources.formatDeleteTeammate(teammate.name), Resources.deleteTeammateLabel,
      null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        void this.delete(teammate, control);
    });
  }

  private async delete(teammate: Teammate, control: Element | null): Promise<void> {
    const ids = [...this.host.querySelectorAll<HTMLElement>(".nol-teamrun-item[data-teammate]")].map(t => t.dataset["teammate"]);
    const at = ids.indexOf(teammate.id);
    const neighbour = ids[at + 1] ?? ids[at - 1];
    if (await this.store.deleteTeammate(teammate, this.report))
      FocusAfterDelete.later(this.injector, control,
        () => Object.isUndefined(neighbour) ? null : this.host.querySelector<HTMLElement>(`.nol-teamrun-item[data-teammate="${CSS.escape(neighbour)}"] .nol-teamrun-delete`),
        () => this.host.querySelector<HTMLElement>(".nol-teamrun-add"));
  }

  private connectionName(kind: string, provider: Provider): string {
    const line = this.formatter.providerLine(kind, provider, this.store.kinds());
    return provider.enabled ? line : Resources.formatDisabledProviderOption(line);
  }

}
