/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, input, output, type InputSignal, type OutputEmitterRef } from "@angular/core";

import { Resources } from "../../../resources";

@Component({
  selector: "nol-teamrun-task-group-header",
  templateUrl: "./task-group-header.component.html",
  styleUrl: "./task-group-header.component.css"
})
export class TaskGroupHeaderComponent {
  public readonly name: InputSignal<string> = input.required<string>();
  public readonly count: InputSignal<number> = input.required<number>();
  public readonly failure: InputSignal<string | null> = input<string | null>(null);
  public readonly level: InputSignal<number> = input<number>(Resources.backgroundTasksHeadingLevel);
  public readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  public readonly headingId: InputSignal<string> = input.required<string>();
  public readonly listId: InputSignal<string> = input.required<string>();
  public readonly toggled: OutputEmitterRef<HTMLElement> = output<HTMLElement>();

  protected readonly resources: typeof Resources = Resources;
}
