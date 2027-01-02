/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { Component, createEnvironmentInjector, DestroyRef, EnvironmentInjector, type Signal, type WritableSignal, computed, inject, signal } from "@angular/core";

import "@noldova/context.core";
import { KeyChord } from "@noldova/desktop.protocol";
import type { Instruction, InstructionKey } from "@noldova/teamrun.protocol";
import {
  ButtonComponent,
  ButtonVariant,
  ConfigurationTableActionDirective,
  ConfigurationTableComponent,
  ConfigurationTableDetailsDirective,
  ConfigurationTableDirective,
  ConfigurationTableFillDirective,
  DialogService,
  TextFieldComponent,
  TooltipDirective
} from "@noldova/ui.components.angular";
import { provideCodeHighlighting } from "@noldova/ui.components.angular/code-highlighting";
import { MarkdownCompareComponent, MarkdownDocumentComponent, MarkdownEditorComponent, provideMarkdown } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import { InstructionMatch } from "../../models/instruction-match";
import { ConfirmRequest } from "../../models/confirm-request";
import { InstructionMode } from "../../enums/instruction-mode";
import { ChatStoreService } from "../../services/chat-store.service";
import { OrganizationStoreService } from "../../services/organization-store.service";
import { ConfirmDialogComponent } from "../confirm-dialog/confirm-dialog.component";

@Component({
  selector: "nol-teamrun-instructions-page",
  imports: [ButtonComponent, ConfigurationTableActionDirective, ConfigurationTableComponent, ConfigurationTableDetailsDirective, ConfigurationTableDirective,
    ConfigurationTableFillDirective, MarkdownCompareComponent, MarkdownDocumentComponent, MarkdownEditorComponent, NgTemplateOutlet, TextFieldComponent, TooltipDirective],
  providers: [ChatStoreService.provider],
  templateUrl: "./instructions-page.component.html",
  styleUrls: ["../failure-row.css", "../stacking-rows.css", "./instructions-page.component.css"]
})
export class InstructionsPageComponent {
  protected readonly resources: typeof Resources = Resources;
  protected readonly modes: typeof InstructionMode = InstructionMode;
  protected readonly text: ButtonVariant = ButtonVariant.Text;
  protected readonly secondary: ButtonVariant = ButtonVariant.Secondary;
  protected readonly saveKeys: string = KeyChord.parse(Resources.instructionSaveKey)
    .label(navigator.platform.startsWith(Resources.macPlatformPrefix) ? Resources.macPlatform : Resources.windowsPlatform);
  protected readonly environment: EnvironmentInjector = createEnvironmentInjector([provideMarkdown(), provideCodeHighlighting({ preload: Resources.instructionCodeLanguages })],
    inject(EnvironmentInjector));
  protected readonly store: ChatStoreService = inject(ChatStoreService);
  protected readonly query: WritableSignal<string> = signal(String.empty);
  protected readonly open: WritableSignal<string | null> = signal(null);
  protected readonly mode: WritableSignal<InstructionMode> = signal(InstructionMode.View);
  protected readonly draft: WritableSignal<string> = signal(String.empty);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly saveError: WritableSignal<string | null> = signal(null);
  protected readonly readError: WritableSignal<string | null> = signal(null);
  protected readonly reading: WritableSignal<boolean> = signal(false);
  protected readonly rows: Signal<readonly Instruction[]> = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const instructions = this.store.instructions() ?? [];
    if (query.length === 0)
      return instructions;
    return instructions.filter(t => [t.name, t.when, InstructionsPageComponent.shownText(t)].some(u => u.toLocaleLowerCase().includes(query)));
  });
  protected readonly isEdited: Signal<boolean> = computed(() => (this.store.instructions() ?? []).some(t => !Object.isNull(t.text)));
  private readonly dialogs: DialogService = inject(DialogService);
  private opened: string = String.empty;

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.environment.destroy());
    void this.list();
  }

  private static shownText(instruction: Instruction): string {
    return instruction.text ?? instruction.defaultText;
  }

  protected textOf(instruction: Instruction): string {
    return InstructionsPageComponent.shownText(instruction);
  }

  protected matchOf(text: string): InstructionMatch {
    return InstructionMatch.of(text, this.query().trim());
  }

  protected matchesOnlyText(instruction: Instruction): boolean {
    const query = this.query().trim().toLocaleLowerCase();
    return query.length > 0 && ![instruction.name, instruction.when].some(t => t.toLocaleLowerCase().includes(query));
  }

  protected search(event: Event): void {
    if (event.target instanceof HTMLInputElement)
      this.query.set(event.target.value);
  }

  protected toggle(instruction: Instruction): void {
    if (this.open() === instruction.key) {
      this.leave(() => this.open.set(null));
      return;
    }
    this.leave(() => this.show(instruction, InstructionMode.View));
  }

  protected edit(instruction: Instruction): void {
    this.leave(() => this.show(instruction, InstructionMode.Edit));
  }

  protected compare(instruction: Instruction): void {
    this.leave(() => this.show(instruction, InstructionMode.Compare));
  }

  protected async save(instruction: Instruction, text: string): Promise<void> {
    this.saveError.set(null);
    if (await this.store.editInstruction(instruction.key, text, t => this.saveError.set(t)))
      this.show(instruction, InstructionMode.View);
  }

  protected cancel(instruction: Instruction): void {
    this.leave(() => this.show(instruction, InstructionMode.View));
  }

  protected async keep(instruction: Instruction): Promise<void> {
    if (await this.store.keepInstruction(instruction.key, t => this.error.set(t)))
      this.show(instruction, InstructionMode.View);
  }

  protected reset(instruction: Instruction): void {
    if (this.open() === instruction.key)
      this.leave(() => void this.resetNow(instruction.key));
    else
      void this.resetNow(instruction.key);
  }

  protected resetAll(): void {
    this.leave(() => void this.resetNow(null));
  }

  protected async retry(): Promise<void> {
    await this.list();
  }

  private async resetNow(key: InstructionKey | null): Promise<void> {
    if (await this.store.resetInstructions(key, t => this.error.set(t)) && (Object.isNull(key) || this.open() === key))
      this.mode.set(InstructionMode.View);
  }

  private show(instruction: Instruction, mode: InstructionMode): void {
    this.saveError.set(null);
    this.opened = InstructionsPageComponent.shownText(instruction);
    this.draft.set(this.opened);
    this.open.set(instruction.key);
    this.mode.set(mode);
  }

  private leave(next: () => void): void {
    if (this.mode() !== InstructionMode.Edit || this.draft() === this.opened) {
      next();
      return;
    }
    const dialog = this.dialogs.open(ConfirmDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("request", new ConfirmRequest(Resources.instructionDiscardTitle, Resources.instructionDiscardQuestion,
      Resources.instructionDiscardLabel, null, true));
    dialog.componentInstance?.answered.subscribe(confirmed => {
      dialog.close();
      if (confirmed)
        next();
    });
  }

  private async list(): Promise<void> {
    this.reading.set(true);
    this.readError.set(await this.store.listInstructions().then(() => null, (error: unknown) => OrganizationStoreService.messageOf(error)));
    this.reading.set(false);
  }
}
