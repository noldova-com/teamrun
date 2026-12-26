/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import "@noldova/context.core";
import { ProviderModel } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CopiedPart } from "../../models/copied-part";
import type { MemberSettingsNote } from "../../models/member-settings-note";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-member-settings-line",
  templateUrl: "./member-settings-line.component.html",
  styleUrls: ["../column.css", "./member-settings-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class MemberSettingsLineComponent implements ICopiedLine {
  public readonly note: InputSignal<MemberSettingsNote> = input.required<MemberSettingsNote>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  private readonly times: TimeFormatService = inject(TimeFormatService);
  protected readonly text: Signal<string> = computed(() => {
    const note = this.note();
    const values: string[] = [];
    if (!Object.isNull(note.model)) {
      const model = ProviderModel.nameOf(note.model);
      values.push(Object.isNull(note.provider) ? `${Resources.modelValueName} ${model}` : model);
    }
    if (!Object.isNull(note.effort))
      values.push(`${Resources.effortValueName} ${Resources.formatEffort(note.effort)}`);
    if (!Object.isNull(note.speed))
      values.push(`${Resources.speedValueName} ${Resources.formatEffort(note.speed)}`);
    return Resources.formatMemberSettingsLine(note.teammateName, note.byName, note.provider, note.defaultOf, values, this.times.time(note.createdAt));
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => [CopiedPart.block(this.text())]);
}
