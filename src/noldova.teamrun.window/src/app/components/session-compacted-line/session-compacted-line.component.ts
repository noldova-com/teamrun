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
import type { SessionCompactedNote } from "../../models/session-compacted-note";

@Component({
  selector: "nol-teamrun-session-compacted-line",
  templateUrl: "./session-compacted-line.component.html",
  styleUrls: ["./session-compacted-line.component.css"]
})
export class SessionCompactedLineComponent {
  public readonly note: InputSignal<SessionCompactedNote> = input.required<SessionCompactedNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  private readonly locale: string = inject(LOCALE_ID);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    return Resources.formatSessionCompactedLine(note.teammateName, formatDate(note.createdAt, Resources.noteLineTimeFormat, this.locale));
  });
}
