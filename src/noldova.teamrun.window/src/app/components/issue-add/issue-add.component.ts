/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, type EffectRef, ElementRef, EnvironmentInjector, inject, input, type InputSignal, output, type OutputEmitterRef,
  type Signal, signal, untracked, viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type HostItem, ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";
import type { TeammateIssue } from "@noldova/teamrun.protocol";
import { ButtonComponent, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { ChatAction } from "../../enums/chat-action";
import { ChatPullRequestList } from "../../models/chat-pull-request-list";
import { IssueAddress } from "../../models/issue-address";
import { ChatPullRequests } from "../../services/chat-pull-requests";
import { ChatStoreService } from "../../services/chat-store.service";
import { TeammateOpenIssues } from "../../services/teammate-open-issues";

@Component({
  selector: "nol-teamrun-issue-add",
  templateUrl: "./issue-add.component.html",
  styleUrl: "./issue-add.component.css",
  imports: [ButtonComponent, TextFieldComponent]
})
export class IssueAddComponent {
  private static nextId: number = 0;

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly environment: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly store: ChatStoreService = ChatStoreService.of(this.context);
  private readonly chats: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly issues: TeammateOpenIssues = TeammateOpenIssues.of(this.context);
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef });
  private readonly chatRead: WritableSignal<Signal<ChatPullRequestList> | null> = signal(null);
  private readonly number: WritableSignal<number | null> = signal(null);
  private readonly askedChatId: WritableSignal<string | null> = signal(null);
  private readonly follows: readonly EffectRef[];
  private isGone: boolean = false;
  private seen: readonly TeammateIssue[] = [];

  public readonly teammateId: InputSignal<string> = input.required<string>();
  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly given: OutputEmitterRef<IssueAddress> = output<IssueAddress>();
  public readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly failureId: string = `nol-teamrun-issue-failure-${IssueAddComponent.nextId++}`;
  protected readonly text: WritableSignal<string> = signal(String.empty);
  protected readonly failure: WritableSignal<string | null> = signal(null);
  protected readonly isBusy: WritableSignal<boolean> = signal(false);
  private readonly followedChatId: Signal<string | null> = computed(() => Object.isNull(this.number()) ? this.chatId() : this.askedChatId());
  private readonly list: Signal<ChatPullRequestList | null> = computed(() => this.chatRead()?.() ?? null);

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
      if (Object.isNull(this.number()))
        this.release();
    });
    this.follows = [
      effect(onCleanup => {
        const chatId = this.followedChatId();
        untracked(() => this.chatRead.set(Object.isNull(chatId) ? null : this.chats.follow(chatId)));
        onCleanup(() => {
          if (!Object.isNull(chatId))
            this.chats.unfollow(chatId);
        });
      }, { injector: this.environment }),
      effect(() => {
        const chatId = this.followedChatId();
        if (!Object.isNull(chatId))
          this.chats.checkFolders(chatId);
      }, { injector: this.environment }),
      effect(() => {
        const number = this.number();
        const list = this.list();
        if (!Object.isNull(number) && list?.isPending !== true)
          untracked(() => this.resolve(number, list));
      }, { injector: this.environment })
    ];
    afterNextRender(() => this.focus());
  }

  public focus(): void {
    this.field().nativeElement.focus();
  }

  protected edit(): void {
    this.text.set(this.field().nativeElement.value);
    this.failure.set(null);
  }

  protected leave(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (this.isBusy() || this.text().trim().length === 0) {
      this.focus();
      return;
    }
    const address = IssueAddress.parse(this.text());
    const number = IssueAddress.numberOf(this.text());
    if (Object.isNull(address) && Object.isNull(number)) {
      this.fail(Resources.issueUnknownText);
      return;
    }
    this.failure.set(null);
    this.isBusy.set(true);
    this.seen = this.issues.listed;
    this.askedChatId.set(this.chatId());
    if (Object.isNull(address))
      this.number.set(number);
    else
      void this.addAsync(address);
  }

  private resolve(number: number, list: ChatPullRequestList | null): void {
    this.number.set(null);
    if (this.isGone)
      this.release();
    const { homes, unreadHomes } = list ?? ChatPullRequestList.reading;
    const [only, ...others] = new Map(homes.map(t => [t.repository.toLowerCase(), t])).values();
    const [unread] = unreadHomes;
    if (!Object.isUndefined(unread))
      this.fail(Resources.formatIssueRepositoriesUnread(unread.text));
    else if (Object.isUndefined(only))
      this.fail(Resources.issueRepositoryUnknownText);
    else if (others.length > 0)
      this.fail(Resources.issueRepositoriesText);
    else
      void this.addAsync(new IssueAddress(only.host, only.path, number));
  }

  private async addAsync(address: IssueAddress): Promise<void> {
    try {
      const item = await this.issues.findAsync(address);
      if (Object.isNull(item)) {
        this.fail(Resources.formatIssueNotFound(address.name));
        return;
      }
      const refusal = IssueAddComponent.refusalOf(address.name, item);
      if (!Object.isNull(refusal)) {
        this.fail(refusal);
        return;
      }
      const own = IssueAddress.ofItem(item);
      await this.issues.giveAsync(own, this.teammateId(), item, this.seen);
      if (this.isGone)
        return;
      this.given.emit(own);
      this.closed.emit();
    }
    catch (error) {
      if (!TeammateOpenIssues.isExpected(error))
        throw error;
      this.fail(error.message);
    }
  }

  private fail(failure: string): void {
    if (this.isGone) {
      this.store.reportFailure(ChatAction.GiveIssue, this.text().trim(), failure, this.askedChatId());
      return;
    }
    this.isBusy.set(false);
    this.failure.set(failure);
    this.focus();
  }

  private release(): void {
    for (const follow of this.follows)
      follow.destroy();
  }

  private static refusalOf(name: string, item: HostItem): string | null {
    if (item.kind !== ReferenceKind.Issue)
      return Resources.formatNotAnIssue(name);
    return item.state === ReferenceState.Open ? null : Resources.formatIssueClosed(name);
  }
}
