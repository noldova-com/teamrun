/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, DestroyRef, type InputSignal, type Signal, type WritableSignal, computed, effect, inject, input, signal, untracked
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import {
  type Chat, ChatMemberSettings, type ChatScratch, NameOrder, type Organization, ProviderAbility, type ProviderModel, type Teammate
} from "@noldova/teamrun.protocol";
import {
  DialogService, IconButtonComponent, type IconName, MenuComponent, MenuGroupComponent, MenuItemActionDirective, MenuItemComponent, MenuItemRowComponent,
  MenuSeparatorComponent, MenuTriggerDirective, OverlayAlignment, OverlaySide, TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatAction } from "../../enums/chat-action";
import { CatalogReads } from "../../models/catalog-reads";
import { CatalogSource } from "../../models/catalog-source";
import { FolderShowLabel } from "../../models/folder-show-label";
import { MainFolder } from "../../models/main-folder";
import { ModelCatalog } from "../../models/model-catalog";
import { ProviderChoice } from "../../models/provider-choice";
import type { TeammateAccounts } from "../../models/teammate-accounts";
import { ChatPlacement } from "../../services/chat-placement";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { ConversationActions } from "../../services/conversation-actions";
import { EngineResync } from "../../services/engine-resync";
import { FormatterService } from "../../services/formatter.service";
import { OrganizationCatalog } from "../../services/organization-catalog";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ScratchFolders } from "../../services/scratch-folders";
import { TeammateAccountReader } from "../../services/teammate-account.reader";
import { UsageFormatterService } from "../../services/usage-formatter.service";
import { CutPathDirective } from "../cut-path.directive";
import { ScratchDialogComponent } from "../scratch-dialog/scratch-dialog.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";
import { TeammateDialogComponent } from "../teammate-dialog/teammate-dialog.component";
import { TeammatePullRequestsComponent } from "../teammate-pull-requests/teammate-pull-requests.component";

@Component({
  selector: "nol-teamrun-conversation-members",
  imports: [CutPathDirective, IconButtonComponent, MenuComponent, MenuGroupComponent, MenuItemActionDirective, MenuItemComponent, MenuItemRowComponent, MenuSeparatorComponent,
    MenuTriggerDirective, TeammateAvatarComponent, TeammatePullRequestsComponent, TooltipDirective],
  templateUrl: "./conversation-members.component.html",
  styleUrl: "./conversation-members.component.css",
  host: {
    "role": "group",
    "[attr.aria-label]": "resources.conversationMembersLabel"
  }
})
export class ConversationMembersComponent {
  private static nextId: number = 0;

  protected readonly resources: typeof Resources = Resources;
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly formatter: FormatterService = inject(FormatterService);
  private readonly usage: UsageFormatterService = inject(UsageFormatterService);
  private readonly accounts: TeammateAccountReader = new TeammateAccountReader(this.store, inject(ClockService));
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly dialogs: DialogService = inject(DialogService);
  protected readonly placement: ChatPlacement = new ChatPlacement(this.context, this.store, this.dialogs);
  protected readonly organizations: OrganizationCatalog = OrganizationCatalog.of(this.context);
  private readonly folderIdPrefix: string = `nol-teamrun-folder-${ConversationMembersComponent.nextId++}`;

  public readonly conversationId: InputSignal<string> = input.required<string>();

  protected readonly members: Signal<readonly Teammate[]> = computed(() => NameOrder.sort(this.store.membersOf(this.conversationId())
    .map(t => this.store.teammateIn(t.chatId, t.teammateId)).filter((t): t is Teammate => !Object.isNull(t)), t => t.name));
  protected readonly conversation: Signal<Chat | null> = computed(() => this.store.conversation(this.conversationId()));
  protected readonly isOrganizationChat: Signal<boolean> = computed(() => !Object.isNull(this.conversation()?.organizationChat ?? null));
  protected readonly attachedFolder: Signal<string | null> = computed(() => this.conversation()?.attachedFolder ?? null);
  protected readonly extraFolders: Signal<readonly string[]> = computed(() => this.store.conversation(this.conversationId())?.extraFolders ?? [],
    { equal: (a, b) => a.length === b.length && a.every((t, i) => t === b[i]) });
  protected readonly missingFolders: WritableSignal<readonly string[]> = signal([]);
  private readonly extrasLabel: Signal<string | null> = computed(() => this.extraFolders().length === 0 ? null
    : Resources.formatExtraFoldersLabel(this.extraFolders().length, this.extraFolders().filter(t => this.isMissing(t)).length));
  protected readonly folderError: Signal<string | null> = computed(() => {
    const chat = this.conversation();
    return !Object.isNull(chat) && this.isFolderUnread(chat) ? this.organizations.loadError() : null;
  });
  protected readonly attachableChat: Signal<Chat | null> = computed(() => {
    const chat = this.conversation();
    const isAttachable = !Object.isNull(chat) && Object.isNull(chat.attachedFolder) && Object.isNull(chat.projectId);
    return isAttachable && (!Object.isNull(this.mainFolderOf(chat)) || this.isFolderUnread(chat)) ? chat : null;
  });
  protected readonly mainRowId: string = `${this.folderIdPrefix}-main`;
  protected readonly scratchRowId: string = `${this.folderIdPrefix}-scratch`;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly beside: OverlaySide = OverlaySide.end;
  protected readonly folderShowLabel: string = FolderShowLabel.of(navigator.platform);
  private readonly scratch: WritableSignal<ChatScratch | null> = signal(null);
  private readonly scratchSize: WritableSignal<number | null> = signal(null);
  private readonly scratchError: WritableSignal<string | null> = signal(null);
  protected readonly scratchPath: Signal<string> = computed(() => this.scratch()?.path ?? String.empty);
  protected readonly hasScratch: Signal<boolean> = computed(() => this.scratch()?.exists === true);
  protected readonly scratchLine: Signal<string> = computed(() => {
    const scratch = this.scratch();
    return this.scratchError() ?? (Object.isNull(scratch) ? Resources.scratchCountingLabel
      : Resources.formatScratchFolderLine(scratch.items.length, this.scratchSize()));
  });
  private scratchReading: AbortController = new AbortController();
  protected readonly foldersGlyph: Signal<IconName> = computed(() => Object.isNull(this.attachedFolder()) ? Resources.extraFoldersIcon
    : Resources.attachFolderIcon);
  protected readonly foldersLabel: Signal<string> = computed(() => {
    const folder = this.attachedFolder();
    const parts = [Object.isNull(folder) ? null : Resources.formatAttachedFolderNote(folder), this.extrasLabel()]
      .filter((t): t is string => !Object.isNull(t));

    return parts.length === 0 ? Resources.addFolderLabel : parts.join(Resources.titleSeparator);
  });
  protected readonly foldersTooltip: Signal<string> = computed(() => {
    const names = this.extraFolders().map(t => Resources.formatFolderLine(this.folderNameOf(t), this.isMissing(t)));
    const label = this.extrasLabel();
    const lines = [this.attachedFolder(), Object.isNull(label) ? null : Resources.formatExtraFoldersTooltip(label, names)]
      .filter((t): t is string => !Object.isNull(t));

    return [...lines.length === 0 ? [Resources.addFolderLabel] : lines, ...this.refusals()].join(Resources.titleSeparator);
  });
  protected readonly others: Signal<readonly Teammate[]> = computed(() => this.store.teammates().filter(t => !this.members().some(u => u.id === t.id)));
  private readonly catalogs: WritableSignal<ReadonlyMap<string, ModelCatalog>> = signal(new Map());
  private readonly catalogReads: CatalogReads = new CatalogReads();
  private folderChecks: number = 0;
  protected readonly refusals: Signal<readonly string[]> = computed(() => {
    const kinds = new Set(this.members().map(t => this.store.providers().find(u => u.id === t.providerId)?.kind));
    return this.store.kinds().filter(t => kinds.has(t.id)).flatMap(t => {
      const reason = t.reasonAgainst(ProviderAbility.ExtraFolders);
      return Object.isNull(reason) ? [] : [Resources.formatExtraFoldersRefused(t.displayName, reason)];
    });
  });

  public constructor() {
    const resynced: WritableSignal<number> = signal(0);
    const unwatchResync = EngineResync.on(this.context, () => resynced.update(t => t + 1));
    inject(DestroyRef).onDestroy(() => {
      unwatchResync();
      this.scratchReading.abort();
      this.catalogReads.release();
    });
    effect(() => {
      resynced();
      const conversationId = this.conversationId();
      const folders = this.extraFolders();
      this.folderChecks += 1;
      const check = this.folderChecks;
      if (folders.length === 0) {
        untracked(() => this.missingFolders.set([]));
        return;
      }
      void this.store.missingFoldersAsync(conversationId).then(missing => {
        if (check === this.folderChecks)
          this.missingFolders.set(missing);
      }, () => undefined);
    });
    effect(() => {
      resynced();
      const active = this.members().map(t =>
        t.inChat(this.activeSettingsOf(t, this.accountsOf(t))));
      const ids = new Set([...[...this.members(), ...active, ...this.others()].map(t => t.providerId), ...this.members().map(t => this.catalogProviderOf(t))]);
      const wanted = [...ids].flatMap(t => {
        const provider = this.store.providers().find(u => u.id === t);
        return Object.isUndefined(provider) || !Object.isNull(this.store.providerStopReason(t)) ? [] : [new CatalogSource(provider.kind, t)];
      });
      untracked(() => {
        for (const source of wanted) {
          const key = ConversationMembersComponent.catalogKey(source.kind, source.providerId);
          this.catalogReads.follow(key, this.store.modelCatalogs.load(source.kind, source.providerId), t => this.catalogs.update(u => new Map(u).set(key, t)));
        }
      });
    });
  }

  protected mainFolderOf(chat: Chat): MainFolder | null {
    if (!Object.isNull(chat.attachedFolder))
      return this.namedFolderOf(chat.attachedFolder, this.store.isAttachedFolderMissing(chat));
    if (!Object.isNull(chat.projectId)) {
      const project = this.store.projects().find(t => t.id === chat.projectId);
      return Object.isUndefined(project) ? null : this.namedFolderOf(project.rootPath, this.store.isFolderMissing(project.id));
    }
    if (this.isFolderUnread(chat))
      return null;
    const shared = this.organizationOf(chat)?.folder ?? null;
    if (!Object.isNull(shared))
      return this.namedFolderOf(shared, false);
    return Object.isNull(chat.ownFolder) ? null : new MainFolder(chat.ownFolder, Resources.ownFolderLabel, false);
  }

  private namedFolderOf(path: string, isMissing: boolean): MainFolder {
    return new MainFolder(path, this.folderNameOf(path), isMissing);
  }

  private isFolderUnread(chat: Chat): boolean {
    return !Object.isNull(ConversationMembersComponent.organizationIdOf(chat)) && !this.organizations.listed() && Object.isNull(this.organizationOf(chat));
  }

  private organizationOf(chat: Chat): Organization | null {
    const organizationId = ConversationMembersComponent.organizationIdOf(chat);
    return this.organizations.organizations().find(t => t.id === organizationId) ?? null;
  }

  private static organizationIdOf(chat: Chat): string | null {
    return !Object.isNull(chat.projectId) ? null : chat.organizationChat?.organizationId ?? chat.place?.organizationId ?? null;
  }

  protected isMissing(folder: string): boolean {
    return this.missingFolders().includes(folder);
  }

  protected extraRowId(index: number): string {
    return `${this.folderIdPrefix}-extra-${index}`;
  }

  protected shortPath(path: string): string {
    return Resources.formatHomePath(path, this.store.homeFolder());
  }

  protected readFolders(): void {
    void this.store.learnDataFolder();
    void this.readScratch();
  }

  private async readScratch(): Promise<void> {
    this.leaveScratch();
    const { signal } = this.scratchReading = new AbortController();
    this.scratch.set(null);
    this.scratchSize.set(null);
    this.scratchError.set(null);
    const folders = new ScratchFolders(this.context);
    try {
      const scratch = await folders.readAsync(this.conversationId(), signal);
      signal.throwIfAborted();
      this.scratch.set(scratch);
      this.scratchSize.set(scratch.size);
      const size = scratch.items.length === 0 ? 0 : await folders.measureAsync(this.conversationId(), null, signal);
      signal.throwIfAborted();
      this.scratchSize.set(size);
    }
    catch (error) {
      if (!signal.aborted)
        this.scratchError.set(OrganizationStoreService.messageOf(error));
    }
  }

  protected leaveScratch(): void {
    this.scratchReading.abort();
  }

  protected showScratch(): void {
    const dialog = this.dialogs.open(ScratchDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("context", this.context);
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("conversationId", this.conversationId());
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected async showFolder(path: string, name: string): Promise<void> {
    try {
      await this.context.showInFolderAsync(path);
    }
    catch {
      this.store.reportFailure(ChatAction.ShowInFolder, path, Resources.formatShowInFolderFailed(name), this.conversationId());
    }
  }

  protected async addFolder(): Promise<void> {
    const folder = await this.context.chooseFolderAsync();
    if (!Object.isNull(folder))
      await this.store.addFolder(this.conversationId(), folder);
  }

  protected add(teammate: Teammate): void {
    const chatId = this.conversationId();
    void (Object.isNull(this.store.answererOf(chatId)) && !this.store.isGoingOn(chatId) ? this.store.chooseResponder(chatId, teammate.id)
      : this.store.addMember(chatId, teammate.id));
  }

  protected openTeammates(): void {
    this.context.openDocument(Resources.teammatesDocumentName, Resources.teammatesDocumentInstance, Resources.teammatesTitle);
  }

  protected folderNameOf(folder: string): string {
    return ConversationActions.folderNameOf(folder);
  }

  protected description(teammate: Teammate): string {
    const accounts = this.accountsOf(teammate);
    const settings = this.activeSettingsOf(teammate, accounts);
    const active = teammate.inChat(settings);
    const usedUp = accounts?.areUsedUp === true ? this.usage.usedUpLabel(accounts.inUse.usage, this.store.poolNameOf(accounts.inUse.usage)) : null;
    const state = this.store.isTeammateProviderDisabled(active, this.conversationId()) ? [Resources.providerDisabledLabel]
      : !Object.isNull(this.store.providerStopReason(active.providerId)) ? [Resources.unavailableTeammateLabel] : Object.isNull(usedUp) ? [] : [usedUp];
    const provider = this.store.providers().find(t => t.id === active.providerId);
    const catalog = Object.isUndefined(provider) ? undefined : this.catalogs().get(ConversationMembersComponent.catalogKey(provider.kind, provider.id));
    const thread = Object.isUndefined(provider) ? null
      : this.store.followedThreadOf(this.conversationId(), teammate.id, provider.kind, provider.id, settings.model, settings.effort);
    const summary = this.formatter.teammateSummary(active, this.store.providers(), this.store.kinds(), catalog, thread, settings);
    const own = this.store.teammate(teammate.id);
    const shown = Object.isNull(own) || own.providerId === teammate.providerId || active !== teammate ? summary
      : Resources.formatOnlyInThisChat(summary, this.formatter.teammateProvider(own, this.store.providers(), this.store.kinds()));
    return [teammate.name, shown, ...state].join(Resources.titleSeparator);
  }

  private activeSettingsOf(teammate: Teammate, accounts: TeammateAccounts | null): ChatMemberSettings {
    if (Object.isNull(accounts))
      return this.currentSettingsOf(teammate);
    if (accounts.inUse === accounts.next)
      return this.accounts.nextSettings(this.conversationId(), teammate, this.currentSettingsOf(teammate), accounts);
    const { entry } = accounts.inUse;
    return new ChatMemberSettings(entry.model, entry.effort, null, entry.providerId);
  }

  private catalogProviderOf(teammate: Teammate): string {
    const next = this.accountsOf(teammate)?.next ?? null;
    return Object.isNull(next) || this.accounts.isOfAnotherKind(teammate, next) ? teammate.providerId : next.provider.id;
  }

  protected catalogOf(teammate: Teammate): ModelCatalog | null {
    const id = this.catalogProviderOf(teammate);
    const provider = this.store.providers().find(t => t.id === id);
    const catalog = Object.isUndefined(provider) ? undefined : this.catalogs().get(ConversationMembersComponent.catalogKey(provider.kind, provider.id));
    return Object.isUndefined(catalog) || !catalog.knowsModels ? null : catalog;
  }

  protected memberSettingsOf(teammate: Teammate): ChatMemberSettings | null {
    return this.store.membersOf(this.conversationId()).find(t => t.teammateId === teammate.id)?.settings ?? null;
  }

  protected awayKindOf(teammate: Teammate): string | null {
    const next = this.accountsOf(teammate)?.next ?? null;
    return Object.isNull(next) || !this.accounts.isOfAnotherKind(teammate, next) ? null
      : ProviderChoice.kindNameOf(next.provider, this.store.kinds());
  }

  protected changeInTeammate(teammate: Teammate): void {
    const dialog = this.dialogs.open(TeammateDialogComponent, Resources.sustainListSelector);
    dialog.componentRef?.setInput("store", this.store);
    dialog.componentRef?.setInput("teammate", this.store.teammate(teammate.id));
    dialog.componentInstance?.closed.subscribe(() => dialog.close());
  }

  protected chosenModelOf(teammate: Teammate): string | null {
    return this.shownSettingsOf(teammate).model;
  }

  protected chosenEffortOf(teammate: Teammate, catalog: ModelCatalog): string | null {
    const model = this.chosenModelOf(teammate);
    return this.shownSettingsOf(teammate).effort ?? catalog.selectedEffortOf(model);
  }

  protected chosenSpeedOf(teammate: Teammate, catalog: ModelCatalog): string | null {
    const model = this.chosenModelOf(teammate);
    return this.shownSettingsOf(teammate).speed ?? catalog.defaultSpeedOf(model);
  }

  protected chooseModel(teammate: Teammate, catalog: ModelCatalog, model: ProviderModel): void {
    if (catalog.isChosen(model, this.chosenModelOf(teammate)))
      return;
    const current = this.shownSettingsOf(teammate);
    const [effort, speed] = [catalog.resolveEffort(model.id, current.effort), catalog.resolveSpeed(model.id, current.speed)];
    void this.setSettings(teammate, catalog, model.id, effort, speed, false, false);
  }

  protected chooseEffort(teammate: Teammate, catalog: ModelCatalog, effort: string): void {
    if (effort === this.chosenEffortOf(teammate, catalog))
      return;
    const current = this.shownSettingsOf(teammate);
    void this.setSettings(teammate, catalog, current.model, effort, current.speed, false, current.usesDefaultSpeed);
  }

  protected chooseSpeed(teammate: Teammate, catalog: ModelCatalog, speed: string): void {
    if (speed === this.chosenSpeedOf(teammate, catalog))
      return;
    const current = this.shownSettingsOf(teammate);
    void this.setSettings(teammate, catalog, current.model, current.effort, speed, current.usesDefaultEffort, false);
  }

  protected useOwnSettings(teammate: Teammate): void {
    void this.store.useOwnSettings(this.conversationId(), teammate.id);
  }

  private accountsOf(teammate: Teammate): TeammateAccounts | null {
    return this.accounts.read(this.conversationId(), teammate, this.currentSettingsOf(teammate));
  }

  private shownSettingsOf(teammate: Teammate): ChatMemberSettings {
    return this.accounts.nextSettings(this.conversationId(), teammate, this.currentSettingsOf(teammate), this.accountsOf(teammate));
  }

  private currentSettingsOf(teammate: Teammate): ChatMemberSettings {
    return teammate.settingsWith(this.memberSettingsOf(teammate));
  }

  private setSettings(teammate: Teammate, catalog: ModelCatalog, model: string | null, effort: string | null, speed: string | null, usesDefaultEffort: boolean,
    usesDefaultSpeed: boolean): Promise<boolean> {
    const providerId = this.memberSettingsOf(teammate)?.providerId ?? null;
    const chosen = new ChatMemberSettings(model, effort, speed, providerId, usesDefaultEffort, usesDefaultSpeed);
    return this.store.chooseInChat(this.conversationId(), teammate.id, catalog.chatChoiceOf(teammate, chosen),
      !Object.isNull(this.accountsOf(teammate)?.next ?? null));
  }

  private static catalogKey(kind: string, providerId: string | null): string {
    return JSON.stringify([kind, providerId]);
  }
}
