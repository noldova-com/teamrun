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
import type { MemberSettingsNote } from "../../models/member-settings-note";

@Component({
  selector: "nol-teamrun-member-settings-line",
  templateUrl: "./member-settings-line.component.html",
  styleUrls: ["./member-settings-line.component.css"]
})
export class MemberSettingsLineComponent {
  public readonly note: InputSignal<MemberSettingsNote> = input.required<MemberSettingsNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  private readonly locale: string = inject(LOCALE_ID);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    const values = [[Resources.modelValueName, note.model], [Resources.effortValueName, note.effort], [Resources.speedValueName, note.speed]]
      .filter((t): t is [string, string] => !Object.isNull(t[1])).map(([name, value]) => `${name} ${value}`);
    return Resources.formatMemberSettingsLine(note.teammateName, note.byName, values, formatDate(note.createdAt, Resources.sessionResetTimeFormat, this.locale));
  });
}
