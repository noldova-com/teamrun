/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, ElementRef, input, type InputSignal, output, type OutputEmitterRef, type Signal, viewChild } from "@angular/core";

import "@noldova/context.core";
import { MergeRuleKind, PullRequestAction } from "@noldova/git.hosting.protocol";
import { ButtonComponent, ButtonVariant, TextFieldComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { PullRequestQuestion } from "../../models/pull-request-question";
import type { PullRequestActing } from "../../services/pull-request-acting";

@Component({
  selector: "nol-teamrun-pull-request-question",
  imports: [ButtonComponent, TextFieldComponent],
  templateUrl: "./pull-request-question.component.html",
  styleUrl: "./pull-request-question.component.css"
})
export class PullRequestQuestionComponent {
  private readonly box: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("box");
  private readonly field: Signal<ElementRef<HTMLElement> | undefined> = viewChild("field", { read: ElementRef });

  public readonly acting: InputSignal<PullRequestActing> = input.required<PullRequestActing>();
  public readonly question: InputSignal<PullRequestQuestion> = input.required<PullRequestQuestion>();
  public readonly number: InputSignal<number> = input.required<number>();
  public readonly title: InputSignal<string> = input.required<string>();
  public readonly ended: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly heading: Signal<string> = computed(() => Resources.formatActingHeading(this.question(), this.number()));
  protected readonly text: Signal<string | null> = computed(() => {
    const question = this.question();
    if (question.action === PullRequestAction.Close)
      return Resources.actingCloseText;
    if (question.skippedRules.length === 0)
      return null;
    return question.isNamed ? Resources.actingNamedText
      : Resources.formatActingSkipped(question.skippedRules.length, question.skippedRules.filter(t => t.kind === MergeRuleKind.Other).length);
  });
  protected readonly rules: Signal<readonly string[]> = computed(() => this.question().isNamed ? Resources.listActingRules(this.question().skippedRules) : []);
  protected readonly wantsComment: Signal<boolean> = computed(() => this.question().action === PullRequestAction.RequestChanges);
  protected readonly isDanger: Signal<boolean> = computed(() => this.question().action === PullRequestAction.Close || this.question().isNamed);
  protected readonly isHeld: Signal<boolean> = computed(() => this.acting().isSending() || this.acting().isUnsure());
  protected readonly isBlocked: Signal<boolean> = computed(() => this.isHeld() || (this.wantsComment() && this.acting().comment().trim().length === 0));

  public focus(): void {
    (this.field() ?? this.box()).nativeElement.focus();
  }

  protected write(event: Event): void {
    this.acting().comment.set((event.target as HTMLTextAreaElement).value);
  }

  protected cancel(): void {
    this.acting().cancel();
    this.ended.emit();
  }

  protected async confirmAsync(event: MouseEvent): Promise<void> {
    if (event.detail > 1)
      return;
    this.box().nativeElement.focus();
    await this.acting().confirmAsync();
    this.tellEnd();
  }

  protected async checkAsync(): Promise<void> {
    this.box().nativeElement.focus();
    await this.acting().checkAsync();
    this.tellEnd();
  }

  private tellEnd(): void {
    if (Object.isNull(this.acting().question()))
      this.ended.emit();
  }
}
