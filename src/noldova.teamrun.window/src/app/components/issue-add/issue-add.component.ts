/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, input, type InputSignal, output, type OutputEmitterRef,
  type Signal, signal, untracked, viewChild, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type HostItem, ReferenceKind, ReferenceState } from "@noldova/git.hosting.protocol";
import { ButtonComponent, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ChatPullRequestList } from "../../models/chat-pull-request-list";
import { IssueAddress } from "../../models/issue-address";
import type { PullRequestBranch } from "../../models/pull-request-branch";
import { ChatPullRequests } from "../../services/chat-pull-requests";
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
  private readonly chats: ChatPullRequests = ChatPullRequests.of(this.context);
  private readonly issues: TeammateOpenIssues = TeammateOpenIssues.of(this.context);
  private readonly field: Signal<ElementRef<HTMLInputElement>> = viewChild.required("field", { read: ElementRef });
  private readonly chatRead: WritableSignal<Signal<ChatPullRequestList> | null> = signal(null);
  private readonly number: WritableSignal<number | null> = signal(null);
  private isGone: boolean = false;

  public readonly teammateId: InputSignal<string> = input.required<string>();
  public readonly chatId: InputSignal<string | null> = input.required<string | null>();
  public readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly failureId: string = `nol-teamrun-issue-failure-${IssueAddComponent.nextId++}`;
  protected readonly text: WritableSignal<string> = signal(String.empty);
  protected readonly failure: WritableSignal<string | null> = signal(null);
  protected readonly isBusy: WritableSignal<boolean> = signal(false);
  private readonly repositories: Signal<readonly PullRequestBranch[] | null> = computed(() => {
    const list = this.chatRead()?.() ?? null;
    if (Object.isNull(list))
      return [];
    return list.isPending ? null : [...new Map(list.branches.map(t => [t.repository, t])).values()];
  });

  public constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.isGone = true;
    });
    effect(onCleanup => {
      const chatId = this.chatId();
      untracked(() => this.chatRead.set(Object.isNull(chatId) ? null : this.chats.follow(chatId)));
      onCleanup(() => {
        if (!Object.isNull(chatId))
          this.chats.unfollow(chatId);
      });
    });
    effect(() => {
      const chatId = this.chatId();
      if (!Object.isNull(chatId))
        this.chats.checkFolders(chatId);
    });
    effect(() => {
      const number = this.number();
      const repositories = this.repositories();
      if (!Object.isNull(number) && !Object.isNull(repositories))
        untracked(() => this.resolve(number, repositories));
    });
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
    if (Object.isNull(address))
      this.number.set(number);
    else
      void this.addAsync(address);
  }

  private resolve(number: number, repositories: readonly PullRequestBranch[]): void {
    this.number.set(null);
    const [only, ...others] = repositories;
    if (Object.isUndefined(only))
      this.fail(Resources.issueRepositoryUnknownText);
    else if (others.length > 0)
      this.fail(Resources.issueRepositoriesText);
    else
      void this.addAsync(new IssueAddress(only.host, only.path, number));
  }

  private async addAsync(address: IssueAddress): Promise<void> {
    try {
      const item = await this.issues.findAsync(address);
      const refusal = IssueAddComponent.refusalOf(address.name, item);
      if (!Object.isNull(refusal) || Object.isNull(item)) {
        this.fail(refusal);
        return;
      }
      await this.issues.giveAsync(address, this.teammateId(), item);
      if (!this.isGone)
        this.closed.emit();
    }
    catch (error) {
      if (!TeammateOpenIssues.isExpected(error))
        throw error;
      this.fail(error.message);
    }
  }

  private fail(failure: string | null): void {
    this.isBusy.set(false);
    this.failure.set(failure);
    if (!this.isGone)
      this.focus();
  }

  private static refusalOf(name: string, item: HostItem | null): string | null {
    if (Object.isNull(item))
      return Resources.formatIssueNotFound(name);
    if (item.kind !== ReferenceKind.Issue)
      return Resources.formatNotAnIssue(name);
    return item.state === ReferenceState.Open ? null : Resources.formatIssueClosed(name);
  }
}
