/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import { MessageAuthor, MessageAuthorKind } from "@noldova/ui.components.angular";
import { MarkdownLightTextOptions } from "@noldova/ui.components.angular/markdown";

import type { ILightRowModel } from "../../src/app/interfaces/i-light-row-model";
import { EditedFilesSummary } from "../../src/app/models/edited-files-summary";
import { LightRowLook } from "../../src/app/models/light-row-look";
import { LightRowShell } from "../../src/app/models/light-row-shell";
import { FormatterService } from "../../src/app/services/formatter.service";
import { Resources } from "../../src/resources";

export class ShellRow {
  public static readonly name: string = "worked for 5s";
  public static readonly text: string = `<div class="nol-markdown-blocks"><p>Done.</p></div>`;
  public static readonly label: string = `<span class="nol-message-label" id="own">Lead, Monday 9:30</span>`;
  private readonly element: HTMLElement = document.createElement("div");

  public constructor(html: string) {
    this.element.innerHTML = html;
    document.body.append(this.element);
  }

  public static header(name: string = ShellRow.name, style: string = "display: flex"): string {
    return `<div class="nol-message-header" style="${style}; width: 300px; font: 14px sans-serif"><span class="name-text">${name}</span>`
      + `<time class="nol-message-time">9:30</time></div>`;
  }

  public static copy(label: string): string {
    return `<button type="button" class="nol-message-copy" aria-label="${label}"></button>`;
  }

  public static stats(label: string): string {
    return `<button type="button" class="stats-button" style="padding: 0; border: 0; font: 14px sans-serif">${label}</button>`;
  }

  public static files(title: string): string {
    return `<nol-teamrun-edited-files><span class="title">${title}</span></nol-teamrun-edited-files>`;
  }

  public static check(look: string): string {
    return `<nol-teamrun-work-check ${Resources.checkLookAttribute}="${look}"><p>Ben accepted it.</p></nol-teamrun-work-check>`;
  }

  public static noFiles(): EditedFilesSummary {
    return new EditedFilesSummary([], TestBed.inject(FormatterService));
  }

  public static look(name: string = ShellRow.name, files: EditedFilesSummary | null = null, shape: string = "shape", stats: string | null = null,
    check: string | null = null): LightRowLook {
    return new LightRowLook(shape, new MessageAuthor("lead", "Lead", MessageAuthorKind.Agent), ["reply"], "m1", "Done.", new MarkdownLightTextOptions(),
      new Date("2026-01-05T09:30:00.000Z"), "9:30", "Monday 9:30", name, [], "5s", stats, files, null, null, check);
  }

  public shell(look: LightRowLook = ShellRow.look()): LightRowShell | null {
    return LightRowShell.of(this.element, look);
  }

  public model(isLaidOut: boolean, look: LightRowLook = ShellRow.look()): ILightRowModel {
    return { element: this.element, isLaidOut, look: () => look };
  }

  public remove(): void {
    this.element.remove();
  }
}
