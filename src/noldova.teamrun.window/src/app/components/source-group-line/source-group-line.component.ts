/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Component, computed, inject, input, type InputSignal, type Signal } from "@angular/core";
import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../../resources";
import type { SourceRows } from "../../models/source-rows";
import type { SourceRun } from "../../models/source-run";
import type { SourceTally } from "../../models/source-tally";
import { TimeFormatService } from "../../services/time-format.service";
import { LineWorkComponent } from "../line-work/line-work.component";

@Component({
  selector: "nol-teamrun-source-group-line",
  imports: [LineWorkComponent],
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
  private readonly tally: Signal<SourceTally> = computed(() => this.run().tally);
  protected readonly count: Signal<string> = computed(() => Resources.formatGroupedCount(this.tally().count));
  protected readonly names: Signal<string> = computed(() => this.tally().names.join(Resources.wakeNamesSeparator));
  protected readonly sent: Signal<string> = computed(() => Resources.formatGroupedSent(this.tally().sentCount));
  protected readonly leastWidth: Signal<number> = computed(() => this.count().length + this.sent().length + Resources.leastGroupedName);
  protected readonly working: Signal<readonly Message[]> = computed(() => this.rows().workingIn(this.run()));
  protected readonly time: Signal<string> = computed(() =>
    Resources.formatGroupedTimes(this.times.time(this.tally().first.createdAt), this.times.time(this.tally().last.createdAt)));
  protected readonly label: Signal<string> = computed(() => `${this.count()}${this.names()}${this.sent()} ${this.time()}`);

  protected toggle(): void {
    this.rows().toggleRun(this.run());
  }
}
