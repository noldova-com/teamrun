/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CopiedPart } from "../../models/copied-part";
import type { SessionResetNote } from "../../models/session-reset-note";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-session-reset-line",
  templateUrl: "./session-reset-line.component.html",
  styleUrls: ["../column.css", "./session-reset-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class SessionResetLineComponent implements ICopiedLine {
  public readonly note: InputSignal<SessionResetNote> = input.required<SessionResetNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  private readonly times: TimeFormatService = inject(TimeFormatService);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    return Resources.formatSessionResetLine(note.teammateName, note.byName, this.times.time(note.createdAt));
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => [CopiedPart.block(this.text())]);
}
