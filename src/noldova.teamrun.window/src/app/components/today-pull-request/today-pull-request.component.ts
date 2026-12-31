/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, type InputSignal, type Signal, untracked, viewChild
} from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type HostItem, type MergeMethod, PullRequestAction } from "@noldova/git.hosting.protocol";
import type { Teammate } from "@noldova/teamrun.protocol";
import {
  ButtonComponent, ButtonVariant, MenuComponent, MenuItemComponent, MenuTriggerDirective, OverlayAlignment, TooltipDirective
} from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { PullRequestIconGroup } from "../../models/pull-request-icon-group";
import type { PullRequestNeed } from "../../models/pull-request-need";
import type { PullRequestQuestion } from "../../models/pull-request-question";
import { ChatStoreService } from "../../services/chat-store.service";
import type { PullRequestActing } from "../../services/pull-request-acting";
import { PullRequestActings } from "../../services/pull-request-actings";
import { PullRequestLooks } from "../../services/pull-request-looks";
import { PullRequestQuestionComponent } from "../pull-request-question/pull-request-question.component";
import { TodayRowComponent } from "../today-row/today-row.component";

@Component({
  selector: "nol-teamrun-today-pull-request",
  imports: [ButtonComponent, MenuComponent, MenuItemComponent, MenuTriggerDirective, PullRequestQuestionComponent, TodayRowComponent, TooltipDirective],
  templateUrl: "./today-pull-request.component.html",
  styleUrls: ["../today-words.css", "./today-pull-request.component.css"]
})
export class TodayPullRequestComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly injector: Injector = inject(Injector);
  private readonly title: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("title");
  private readonly box: Signal<PullRequestQuestionComponent | undefined> = viewChild(PullRequestQuestionComponent);
  private isAsking: boolean = false;

  public readonly need: InputSignal<PullRequestNeed> = input.required<PullRequestNeed>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isGone: InputSignal<boolean> = input<boolean>(false);

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly pullRequest: Signal<HostItem> = computed(() => this.need().item.item);
  protected readonly teammate: Signal<Teammate | null> = computed(() => this.store.teammate(this.need().teammateId));
  protected readonly look: Signal<PullRequestIconGroup> = computed(() => PullRequestLooks.groupOf(this.pullRequest().state, 1));
  protected readonly state: Signal<string> = computed(() => this.need().item.isFailing ? Resources.todayCheckFailedLabel : Resources.todayReadyLabel);
  protected readonly titleId: Signal<string> = computed(() => Resources.formatTodayPullRequestId(this.need().id));
  protected readonly nameId: Signal<string> = computed(() => `${this.titleId()}${Resources.waitingRowNameSuffix}`);
  protected readonly contextIds: Signal<string> = computed(() => `${this.nameId()} ${this.titleId()}`);
  protected readonly acting: Signal<PullRequestActing> = computed(() => PullRequestActings.of(this.context).actingOf(this.pullRequest().reference));
  protected readonly question: Signal<PullRequestQuestion | null> = computed(() => this.acting().question());

  public constructor() {
    effect(() => {
      const acting = this.acting();
      const { item } = this.need();
      untracked(() => acting.follow(item, false, null));
    });
    effect(() => {
      const isAsking = !Object.isNull(this.question());
      if (this.isAsking && !isAsking && untracked(() => this.box()?.hasFocus) === true)
        this.title().nativeElement.focus();
      this.isAsking = isAsking;
    });
  }

  protected open(): void {
    void this.context.openLinkAsync(this.pullRequest().url);
  }

  protected merge(method: MergeMethod | undefined): void {
    this.acting().ask(PullRequestAction.Merge, method ?? null);
    afterNextRender(() => this.box()?.focus(), { injector: this.injector });
  }
}
