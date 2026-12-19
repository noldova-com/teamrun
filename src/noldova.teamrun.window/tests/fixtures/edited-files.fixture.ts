/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { DetailKind, type DiffLine, FileChangeReader, type FileChangeSummary, FileEdit, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { EditedFilesComponent } from "../../src/app/components/edited-files/edited-files.component";
import { ReplyExpansion } from "../../src/app/models/reply-expansion";
import { ExpandedStates } from "./expanded-states.fixture";
import { PartReads } from "./part-reads.fixture";
import { ShownPath } from "./shown-path.fixture";
import { Wait } from "./wait.fixture";

export class EditedFilesFixture {
  private static readonly tooltipSelector: string = ".cdk-overlay-container nol-tooltip";
  public readonly fixture: ComponentFixture<EditedFilesComponent>;
  public readonly expansion: ReplyExpansion;

  private constructor(fixture: ComponentFixture<EditedFilesComponent>, expansion: ReplyExpansion) {
    this.fixture = fixture;
    this.expansion = expansion;
  }

  public get element(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get foldState(): string {
    const header = this.one("button.header");
    return [header.getAttribute("aria-expanded"), header.querySelector(".chevron")?.textContent, this.element.querySelectorAll(".files > li").length,
      this.expansion.fileList()].join(" ");
  }

  public static render(edits: readonly (FileEdit | FileChangeSummary)[], rootPath: string | null = null, expansion: ReplyExpansion = new ReplyExpansion(),
    foldable: boolean = false): EditedFilesFixture {
    TestBed.configureTestingModule({ imports: [EditedFilesComponent] });
    const fixture = TestBed.createComponent(EditedFilesComponent);
    fixture.componentRef.setInput("edits", edits);
    fixture.componentRef.setInput("rootPath", rootPath);
    fixture.componentRef.setInput("expansion", expansion);
    fixture.componentRef.setInput("foldable", foldable);
    fixture.detectChanges();
    return new EditedFilesFixture(fixture, expansion);
  }

  public static edit(path: string, lines: DiffLine[]): FileEdit {
    return new FileEdit(path, "update", lines);
  }

  public static codexEdits(changes: readonly object[]): readonly FileEdit[] {
    const detail = new MessageDetail(0, DetailKind.FileChange, "File changes", JSON.parse(JSON.stringify({ changes })), "t");
    return new FileChangeReader().editsOf(new Message("m", "c", 0, MessageAuthor.User, null, MessageStatus.Completed, [detail], null, "t", null, "t"));
  }

  public static async tooltipOfAsync(target: Element): Promise<string | null> {
    await userEvent.hover(target);
    await Wait.until(() => expect(EditedFilesFixture.tooltip()).not.toBeNull());
    const shown = EditedFilesFixture.tooltip()?.textContent?.trim() ?? null;
    await userEvent.unhover(target);
    await Wait.until(() => expect(EditedFilesFixture.tooltip()).toBeNull());
    return shown;
  }

  public static tooltip(): HTMLElement | null {
    return document.querySelector<HTMLElement>(EditedFilesFixture.tooltipSelector);
  }

  public static box(target: Element): DOMRect {
    return target.getBoundingClientRect();
  }

  public static middle(rect: DOMRect): number {
    return rect.top + rect.height / 2;
  }

  public static space(step: number): number {
    return AppearanceFixture.measureLook(`space-${step}`);
  }

  public static buttonNamed(root: ParentNode, label: string): HTMLButtonElement {
    return PartReads.buttonOf(PartReads.one(root, `button[aria-label="${label}"]`));
  }

  public static expandButton(row: ParentNode): HTMLButtonElement {
    return PartReads.buttonOf(row.querySelector(".file > .arrow"));
  }

  public static expandedStates(row: ParentNode): ExpandedStates {
    const name = PartReads.one(row, "button.name").getAttribute("aria-expanded");
    return new ExpandedStates(name, EditedFilesFixture.expandButton(row).getAttribute("aria-expanded"));
  }

  public static shownPaths(root: ParentNode): ShownPath[] {
    return [...root.querySelectorAll<HTMLElement>(".path")].map(t => new ShownPath(PartReads.one(t, ".directory").textContent, t.textContent ?? ""));
  }

  public static countsOf(row: Element, first: string): string {
    return [first, ".added", ".removed"].flatMap(t => row.querySelector(t)?.textContent?.trim() ?? []).join(" ");
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.element, selector);
  }

  public all(selector: string): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>(selector)];
  }

  public button(selector: string): HTMLButtonElement {
    return PartReads.buttonOf(this.one(selector));
  }

  public names(): string[] {
    return this.all(".path").map(t => t.textContent ?? "");
  }

  public rowsShown(): string[] {
    const header = this.one(".header");
    return [EditedFilesFixture.countsOf(header, ".title"),
      ...this.all("button.name").map(t => `${t.querySelector(".path")?.textContent} ${EditedFilesFixture.countsOf(t, ".kind")}`)];
  }

  public columns(): string[] {
    const edgeOf = (selector: string, edge: (rect: DOMRect) => number): string =>
      [...new Set(this.all(selector).map(t => Math.round(edge(EditedFilesFixture.box(t)) * 4) / 4))].join(" ");
    return [edgeOf(".name > .added", t => t.right), edgeOf(".name > .removed", t => t.right), edgeOf(".name > .kind", t => t.left), edgeOf(".arrow", t => t.right)];
  }

  public columnGaps(): number[] {
    const boxes = (selector: string): DOMRect[] => this.all(selector).map(t => EditedFilesFixture.box(t));
    const added = Math.max(...boxes(".name > .added").map(t => t.right));
    const removed = boxes(".name > .removed");
    const word = Math.min(...boxes(".name > .kind").map(t => t.left));
    return [Math.min(...removed.map(t => t.left)) - added, word - Math.max(...removed.map(t => t.right))];
  }

  public async clickAsync(button: HTMLElement): Promise<void> {
    button.click();
    await this.fixture.whenStable();
    this.fixture.detectChanges();
  }

  public async pressAsync(keys: string): Promise<void> {
    await userEvent.keyboard(keys);
    this.fixture.detectChanges();
  }
}
