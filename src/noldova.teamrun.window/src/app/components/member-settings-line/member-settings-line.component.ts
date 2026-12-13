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
import { ProviderModel } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import type { MemberSettingsNote } from "../../models/member-settings-note";

@Component({
  selector: "nol-teamrun-member-settings-line",
  templateUrl: "./member-settings-line.component.html",
  styleUrls: ["../column.css", "./member-settings-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class MemberSettingsLineComponent {
  public readonly note: InputSignal<MemberSettingsNote> = input.required<MemberSettingsNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  private readonly locale: string = inject(LOCALE_ID);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    const values: string[] = [];
    if (!Object.isNull(note.model))
      values.push(`${Resources.modelValueName} ${ProviderModel.nameOf(note.model)}`);
    if (!Object.isNull(note.effort))
      values.push(`${Resources.effortValueName} ${note.effort}`);
    if (!Object.isNull(note.speed))
      values.push(`${Resources.speedValueName} ${note.speed}`);
    return Resources.formatMemberSettingsLine(note.teammateName, note.byName, values, formatDate(note.createdAt, Resources.noteLineTimeFormat, this.locale));
  });
}
