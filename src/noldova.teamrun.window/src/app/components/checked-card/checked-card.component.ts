/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Component, computed, ElementRef, inject, Injector, input, type InputSignal, output, type OutputEmitterRef, type Signal,
  viewChild } from "@angular/core";

import "@noldova/context.core";
import { CheckedRunState, type WorkCheck, WorkCheckState } from "@noldova/teamrun.protocol";
import { AvatarComponent, AvatarSize, ButtonComponent, ButtonVariant, CardComponent, TextFieldComponent,
  TooltipDirective } from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CheckDraft } from "../../models/check-draft";
import { CopiedPart } from "../../models/copied-part";

@Component({
  selector: "nol-checked-card",
  imports: [AvatarComponent, ButtonComponent, CardComponent, TextFieldComponent, TooltipDirective],
  templateUrl: "./checked-card.component.html",
  styleUrl: "./checked-card.component.css"
})
export class CheckedCardComponent implements ICopiedLine {
  private readonly words: Signal<ElementRef<HTMLTextAreaElement> | undefined> = viewChild("words", { read: ElementRef });
  private readonly back: Signal<ElementRef<HTMLElement> | undefined> = viewChild("back", { read: ElementRef });
  private readonly injector: Injector = inject(Injector);

  public readonly work: InputSignal<WorkCheck> = input.required<WorkCheck>();
  public readonly time: InputSignal<string> = input.required<string>();
  public readonly checkedAt: InputSignal<string> = input.required<string>();
  public readonly changes: InputSignal<readonly string[] | null> = input<readonly string[] | null>(null);
  public readonly initials: InputSignal<string | null> = input<string | null>(null);
  public readonly color: InputSignal<number | null> = input<number | null>(null);
  public readonly problem: InputSignal<string | null> = input<string | null>(null);
  public readonly draft: InputSignal<CheckDraft> = input(new CheckDraft(String.empty));
  public readonly accepted: OutputEmitterRef<void> = output<void>();
  public readonly stopped: OutputEmitterRef<void> = output<void>();
  public readonly shown: OutputEmitterRef<void> = output<void>();
  public readonly sentBack: OutputEmitterRef<string> = output<string>();

  protected readonly byline: AvatarSize = AvatarSize.Byline;
  protected readonly primary: ButtonVariant = ButtonVariant.Primary;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly icons: Readonly<Record<CheckedRunState, string>> = {
    [CheckedRunState.Running]: "more_horiz", [CheckedRunState.Passed]: "check", [CheckedRunState.Failed]: "close", [CheckedRunState.None]: "remove"
  };
  protected readonly isOutdated: Signal<boolean> = computed(() => {
    const [asked, work] = [this.draft().asked(), this.work()];
    return !Object.isNull(asked) && (asked.messageId !== work.messageId || asked.at !== work.at);
  });
  protected readonly isDone: Signal<boolean> = computed(() => this.work().state === WorkCheckState.Done);
  protected readonly counts: Signal<string> = computed(() => {
    const check = this.work();
    return check.files === 0 ? String.empty
      : `${check.files} ${check.files === 1 ? "file" : "files"}, ${check.added} ${check.added === 1 ? "line" : "lines"} added, ${check.removed} removed`;
  });
  protected readonly isClean: Signal<boolean> = computed(() => {
    const check = this.work();
    return this.isDone() && check.points.length === 0 && check.runs.every(t => t.state !== CheckedRunState.Failed);
  });
  protected readonly said: Signal<string> = computed(() => {
    const check = this.work();
    if (check.isRunning)
      return `${check.step}.`;
    if (!this.isDone())
      return `didn't finish the check. ${check.step}`;
    const { found, writer } = check;
    const open = check.points.length;
    const gone = found - open;
    if (open > 1)
      return `checked it. ${open} points are open${gone > 0 ? `, and ${gone} ${gone === 1 ? "is" : "are"} settled` : String.empty}.`;
    if (open === 1)
      return check.points.every(t => Object.isNull(t.reply)) ? "checked it. 1 point is open."
        : `checked it. 1 point is open, and ${writer} sees it differently.`;
    return found === 0 ? "checked it and found no fault."
      : `checked it. It found ${found === 1 ? "1 fault" : `${found} faults`}, and ${writer} settled ${found === 1 ? "it" : found === 2 ? "both" : "them all"}.`;
  });
  protected readonly names: Signal<string> = computed(() => (this.changes() ?? []).join(", "));
  protected readonly hasChanges: Signal<boolean> = computed(() => this.names() !== String.empty);
  protected readonly since: Signal<string> = computed(() => {
    const changes = this.changes();
    if (Object.isNull(changes))
      return `Checked ${this.checkedAt()}`;
    if (changes.length === 0)
      return "Nothing changed since";
    return `${changes.length} ${changes.length === 1 ? "file" : "files"} changed since`;
  });
  protected readonly outdated: string = "The check changed while you wrote. Read it before you send your words back.";
  public readonly copiedParts: Signal<readonly (CopiedPart | string)[]> = computed(() => {
    const work = this.work();
    return [
      work.what, work.why, this.counts(), `${work.checker} ${work.provider} ${this.said()}`, this.time(),
      ...work.points.flatMap(t => [[t.text, t.path].filter(u => !Object.isNull(u)).join(" "),
        ...Object.isNull(t.reply) ? [] : [`${work.writer} answered: ${t.reply}`]]),
      ...work.runs.flatMap(t => [t.text, CopiedPart.block(t.output)]),
      ...work.unsure.map(t => `Not sure: ${t}`),
      ...work.limits,
      ...this.isDone() ? [`${this.since()} ${this.names()}`.trim()] : [],
      ...this.isOutdated() ? [this.outdated] : []
    ];
  });

  protected open(): void {
    this.draft().asked.set(this.work());
    afterNextRender(() => this.words()?.nativeElement.focus(), { injector: this.injector });
  }

  protected write(field: EventTarget | null): void {
    if (field instanceof HTMLTextAreaElement)
      this.draft().text.set(field.value);
  }

  protected sendBack(): void {
    const text = this.draft().text();
    if (!String.isNullOrWhitespace(text))
      this.sentBack.emit(text);
  }

  protected take(): void {
    this.draft().asked.set(this.work());
    this.words()?.nativeElement.focus();
  }

  protected leave(): void {
    this.draft().drop();
    afterNextRender(() => this.back()?.nativeElement.focus(), { injector: this.injector });
  }
}
