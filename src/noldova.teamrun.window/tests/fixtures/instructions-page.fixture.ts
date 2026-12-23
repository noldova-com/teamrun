/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { type JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { Instruction, InstructionEditParams, InstructionKey, InstructionKeyParams, MethodName } from "@noldova/teamrun.protocol";
import { CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { InstructionsPageComponent } from "../../src/app/components/instructions-page/instructions-page.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class InstructionsPage {
  public static readonly plan: Instruction = new Instruction(InstructionKey.Plan, "Plan tool", "Every turn", "Keep a plan.", null, null, false, []);
  public static readonly scratch: Instruction = new Instruction(InstructionKey.Scratch, "Scratch folder", "Every turn, when the chat has a scratch folder",
    "Your scratch folder is {scratch folder}: keep notes there.", "Keep **all** notes in {scratch folder}.", "Your scratch folder is {scratch folder}.", false,
    ["scratch folder"]);
  public static readonly title: Instruction = new Instruction(InstructionKey.Title, "Chat title", "TeamRun's title session", "Write a title for {opening}.",
    null, null, true, ["opening"]);
  public readonly context: FakeWindowPartContext;
  public instructions: readonly Instruction[] = [InstructionsPage.plan, InstructionsPage.scratch, InstructionsPage.title];
  public unreadable: boolean = false;
  private host: ComponentFixture<InstructionsPageComponent> | null = null;

  public constructor() {
    this.context = SampleData.createContext()
      .answer(MethodName.InstructionList, () => this.list())
      .answer(MethodName.InstructionEdit, t => this.edit(t))
      .answer(MethodName.InstructionKeep, t => this.keep(t))
      .answer(MethodName.InstructionReset, t => this.reset(t));
  }

  public async openAsync(): Promise<void> {
    await ChatStoreService.of(this.context).initialize();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: this.context }, CodeHighlightingFixture.sharedShiki] });
    const host = TestBed.createComponent(InstructionsPageComponent);
    this.host = host;
    host.autoDetectChanges();
    await host.whenStable();
    await Wait.until(() => expect(this.texts(".nol-teamrun-instruction-name").length + this.texts(".nol-teamrun-read-failed").length).toBeGreaterThan(0));
  }

  public element(): HTMLElement {
    return PartReads.elementOf(Required.of(this.host).nativeElement);
  }

  public one<T extends HTMLElement>(selector: string, root: ParentNode = this.element()): T {
    return Required.of(root.querySelector<T>(selector));
  }

  public texts(selector: string, root: ParentNode = this.element()): string[] {
    return [...root.querySelectorAll(selector)].map(t => Required.of(t.textContent).trim().replace(/\s+/gu, " "));
  }

  public row(key: InstructionKey): HTMLElement {
    return this.one(`.nol-teamrun-instruction[data-instruction="${key}"]`);
  }

  public detail(): HTMLElement {
    return this.one(".nol-teamrun-instruction-detail");
  }

  public columnWidths(): number[] {
    return [...this.one("thead tr").children].map(t => Math.round(t.getBoundingClientRect().width));
  }

  public nameLines(key: InstructionKey): number {
    const range = document.createRange();
    range.selectNodeContents(this.one(".nol-teamrun-instruction-name", this.row(key)));
    return new Set([...range.getClientRects()].filter(t => t.width > 0).map(t => Math.round(t.top))).size;
  }

  public textTop(element: HTMLElement): number {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT,
      t => Object.isNull(t.parentElement?.closest(".material-symbols-rounded") ?? null) && Required.of(t.textContent).trim().length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP);
    const range = document.createRange();
    range.selectNodeContents(Required.of(walker.nextNode()));
    return Required.of([...range.getClientRects()].find(t => t.width > 0)).top;
  }

  public async searchAsync(text: string): Promise<void> {
    const field = this.one<HTMLInputElement>("input.nol-teamrun-instructions-search");
    await userEvent.clear(field);
    if (text.length > 0)
      await userEvent.type(field, text);
  }

  public inputFrom(target: EventTarget): void {
    Required.of(this.host).debugElement.query(By.css("input.nol-teamrun-instructions-search")).triggerEventHandler("input", { target });
  }

  public button(label: string, root: ParentNode = this.element()): HTMLButtonElement {
    return Required.of([...root.querySelectorAll<HTMLButtonElement>("button")].find(t => Required.of(t.textContent).trim() === label));
  }

  public inDialog<T extends HTMLElement>(selector: string): T {
    return Required.of(document.querySelector<T>(`nol-dialog ${selector}`));
  }

  private list(): JsonValue {
    if (this.unreadable)
      throw new RuntimeRequestException(FailureCode.Unavailable, "The runtime is restarting.");
    return this.instructions.map(t => t.toJson());
  }

  private edit(parameters: JsonValue): JsonValue {
    const params = InstructionEditParams.fromJson(parameters);
    const current = Required.of(this.instructions.find(t => t.key === params.key));
    const edited = new Instruction(current.key, current.name, current.when, current.defaultText, params.text, current.defaultText, current.locked,
      current.variables);
    this.instructions = this.instructions.map(t => t.key === edited.key ? edited : t);
    return edited.toJson();
  }

  private keep(parameters: JsonValue): JsonValue {
    const key = Required.of(InstructionKeyParams.fromJson(parameters).key);
    const current = Required.of(this.instructions.find(t => t.key === key));
    const kept = new Instruction(current.key, current.name, current.when, current.defaultText, current.text, current.defaultText, current.locked,
      current.variables);
    this.instructions = this.instructions.map(t => t.key === kept.key ? kept : t);
    return kept.toJson();
  }

  private reset(parameters: JsonValue): JsonValue {
    const key = InstructionKeyParams.fromJson(parameters).key;
    this.instructions = this.instructions.map(t => Object.isNull(key) || t.key === key
      ? new Instruction(t.key, t.name, t.when, t.defaultText, null, null, t.locked, t.variables) : t);
    return null;
  }
}
