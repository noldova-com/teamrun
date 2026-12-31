/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type InputSignal, output,
  type OutputEmitterRef, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type CheckCandidate, type PrivateFolder, type Teammate, TeammateName, type WorkCheck, type WorkCheckOptions,
  WorkCheckState } from "@noldova/teamrun.protocol";
import { AvatarSize, ButtonComponent, ButtonVariant, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuNoteComponent,
  MenuTriggerDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { CheckDraft } from "../../models/check-draft";
import type { CheckNews } from "../../models/check-news";
import { ChatStoreService } from "../../services/chat-store.service";
import { ConversationActions } from "../../services/conversation-actions";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { TimeFormatService } from "../../services/time-format.service";
import { WorkCheckStoreService } from "../../services/work-check-store.service";
import { CheckedCardComponent } from "../checked-card/checked-card.component";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "nol-teamrun-work-check",
  imports: [
    ButtonComponent, CheckedCardComponent, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuNoteComponent, MenuTriggerDirective,
    TeammateAvatarComponent
  ],
  providers: [WorkCheckStoreService.provider],
  templateUrl: "./work-check.component.html",
  styleUrl: "./work-check.component.css",
  host: {
    "class": "nol-teamrun-work-check", "[class.empty]": "check() === null && !isOffered() && !isKept()", "[attr.data-check-look]": "look()"
  }
})
export class WorkCheckComponent {
  private readonly checks: WorkCheckStoreService = inject(WorkCheckStoreService);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly injector: Injector = inject(Injector);
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private reads: number = 0;

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly messageId: InputSignal<string> = input.required<string>();
  public readonly writer: InputSignal<string> = input.required<string>();
  public readonly shown: OutputEmitterRef<void> = output<void>();

  protected readonly byline: AvatarSize = AvatarSize.Byline;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly options: WritableSignal<WorkCheckOptions | null> = signal(null);
  private readonly isBusy: WritableSignal<boolean> = signal(false);
  protected readonly builds: WritableSignal<boolean> = signal(false);
  protected readonly isKept: WritableSignal<boolean> = signal(false);
  protected readonly problem: WritableSignal<string | null> = signal(null);
  protected readonly isOffered: Signal<boolean> = computed(() => this.checks.isOffered(this.chatId()));
  protected readonly check: Signal<WorkCheck | null> = computed(() => this.checks.checkOf(this.chatId(), this.messageId()));
  protected readonly isAccepted: Signal<boolean> = computed(() => this.check()?.state === WorkCheckState.Accepted);
  protected readonly look: Signal<string | null> = computed(() => {
    const check = this.check();
    return Object.isNull(check) || !Object.isNull(this.problem()) ? null
      : this.checks.lookOf(check, this.teammateOf(check.checkerId)?.name ?? null, this.colorOf(check));
  });
  protected readonly canRepeat: Signal<boolean> = computed(() => {
    const check = this.check();
    return check?.state !== WorkCheckState.Done || this.checks.newsOf(check)?.isNaming === true;
  });
  private readonly isInView: WritableSignal<boolean> = signal(false);

  public constructor() {
    const sight = new IntersectionObserver(entries => {
      for (const { isIntersecting } of entries)
        this.isInView.set(isIntersecting);
    });
    sight.observe(this.host.nativeElement);
    inject(DestroyRef).onDestroy(() => sight.disconnect());
    effect(() => this.checks.watch(this.chatId()));
    effect(onCleanup => {
      const check = this.check();
      if (this.isInView() && !Object.isNull(check) && check.state === WorkCheckState.Done)
        onCleanup(this.checks.follow(check));
    });
    effect(() => {
      const check = this.check();
      if (!Object.isNull(check))
        this.draftFor(check).asked();
      this.isOffered();
      this.canRepeat();
      if (this.host.nativeElement.contains(document.activeElement))
        afterNextRender(() => this.keepFocus(), { injector: this.injector });
    });
  }

  protected timeOf({ at }: WorkCheck): string {
    return this.times.time(at);
  }

  protected acceptedBy({ checker }: WorkCheck): string {
    return Resources.formatWorkAccepted(checker);
  }

  protected newsOf(work: WorkCheck): CheckNews | null {
    return this.checks.newsOf(work);
  }

  protected draftFor(work: WorkCheck): CheckDraft {
    return this.checks.draftFor(work);
  }

  protected initialsOf({ checker }: WorkCheck): string {
    return TeammateName.initials(checker);
  }

  protected colorOf({ checkerId }: WorkCheck): number | null {
    return this.store.teammateColor(checkerId);
  }

  protected nameOf({ folder }: PrivateFolder): string {
    return ConversationActions.folderNameOf(folder);
  }

  protected pathOf({ folder, place }: PrivateFolder): string {
    return place === folder ? folder : `${folder}, which leads to ${place}`;
  }

  protected teammateOf(id: string): Teammate | null {
    return this.store.teammates().find(t => t.id === id) ?? null;
  }

  protected async readAsync(): Promise<void> {
    const read = ++this.reads;
    this.options.set(null);
    this.problem.set(null);
    try {
      const options = await this.checks.readAsync(this.messageId());
      if (read !== this.reads)
        return;
      this.builds.set(options.isTrusted);
      this.options.set(options);
    }
    catch (error) {
      if (read === this.reads)
        this.problem.set(OrganizationStoreService.messageOf(error));
    }
  }

  protected start(checker: CheckCandidate, { commandsKey }: WorkCheckOptions): void {
    void this.runAsync(() => this.checks.startAsync(this.messageId(), checker, this.builds(), commandsKey));
  }

  protected keep(folder: PrivateFolder): void {
    void this.runAsync(async () => {
      await this.checks.keepFolderAsync(folder);
      this.isKept.set(true);
    });
  }

  protected free(folder: PrivateFolder): void {
    void this.runAsync(() => this.checks.freeFolderAsync(folder));
  }

  protected stop(): void {
    void this.runAsync(() => this.checks.stopAsync(this.messageId()));
  }

  protected accept(work: WorkCheck, seen: CheckNews | null): void {
    void this.runAsync(async () => {
      const refused = await this.checks.acceptAsync(work, seen);
      if (!Object.isNull(refused) && seen?.isNaming === true)
        this.problem.set(Resources.workChangedAgain);
    });
  }

  protected sendBack(work: WorkCheck, text: string): void {
    void this.runAsync(() => this.checks.sendBackAsync(work, text));
  }

  private async runAsync(ask: () => Promise<void>): Promise<void> {
    if (this.isBusy())
      return;
    this.isBusy.set(true);
    this.problem.set(null);
    try {
      await ask();
    }
    catch (error) {
      this.problem.set(OrganizationStoreService.messageOf(error));
    }
    finally {
      this.isBusy.set(false);
    }
  }

  private keepFocus(): void {
    const host = this.host.nativeElement;
    const seen = [...host.querySelectorAll("button")].filter(t => t.checkVisibility({ visibilityProperty: true }));
    if (!host.contains(document.activeElement) || host.querySelector(".waiting") === document.activeElement)
      (seen.at(-1) ?? host.querySelector<HTMLElement>("p[tabindex]"))?.focus();
  }
}
