/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import { Component, computed, inject, input, type InputSignal, LOCALE_ID, type Signal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../../resources";
import type { SessionResetNote } from "../../models/session-reset-note";

@Component({
  selector: "nol-teamrun-session-reset-line",
  templateUrl: "./session-reset-line.component.html",
  styleUrls: ["../column.css", "./session-reset-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class SessionResetLineComponent {
  public readonly note: InputSignal<SessionResetNote> = input.required<SessionResetNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  private readonly locale: string = inject(LOCALE_ID);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    return Resources.formatSessionResetLine(note.teammateName, note.byName, formatDate(note.createdAt, Resources.noteLineTimeFormat, this.locale));
  });
}
