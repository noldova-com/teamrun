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
import type { SourceRows } from "../../models/source-rows";
import type { SourceRun } from "../../models/source-run";
import type { SourceTally } from "../../models/source-tally";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-source-group-line",
  templateUrl: "./source-group-line.component.html",
  styleUrls: ["../column.css", "../fold-line.css", "../sent-message/sent-message.component.css", "./source-group-line.component.css"],
  host: { class: "nol-teamrun-column" }
})
export class SourceGroupLineComponent {
  private readonly times: TimeFormatService = inject(TimeFormatService);

  public readonly run: InputSignal<SourceRun> = input.required<SourceRun>();
  public readonly rows: InputSignal<SourceRows> = input.required<SourceRows>();
  public readonly labelId: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly isOpen: Signal<boolean> = computed(() => this.rows().isOpen(this.run()));
  private readonly tally: Signal<SourceTally> = computed(() => this.isOpen() ? this.run().all : this.run().hidden);
  protected readonly label: Signal<string> = computed(() => Resources.formatGroupedMessages(this.tally().count, this.tally().names, this.tally().sentCount));
  protected readonly time: Signal<string> = computed(() =>
    Resources.formatGroupedTimes(this.times.time(this.tally().first.createdAt), this.times.time(this.tally().last.createdAt)));

  protected toggle(): void {
    this.rows().toggleRun(this.run());
  }
}
