/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, input, type InputSignal, output, type OutputEmitterRef, type Signal } from "@angular/core";

import "@noldova/context.core";
import type { Teammate } from "@noldova/teamrun.protocol";
import { AvatarSize, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { TeammateAvatarComponent } from "../teammate-avatar/teammate-avatar.component";

@Component({
  selector: "nol-teamrun-today-row",
  imports: [TeammateAvatarComponent, TooltipDirective],
  templateUrl: "./today-row.component.html",
  styleUrl: "./today-row.component.css",
  host: { role: "listitem", "[class.gone]": "isGone()", "[inert]": "isGone()", "(click)": "open($event)" }
})
export class TodayRowComponent {
  public readonly teammate: InputSignal<Teammate | null> = input.required<Teammate | null>();
  public readonly others: InputSignal<readonly string[]> = input<readonly string[]>([]);
  public readonly chat: InputSignal<string> = input.required<string>();
  public readonly chatTooltip: InputSignal<string | null> = input<string | null>(null);
  public readonly at: InputSignal<string> = input.required<string>();
  public readonly now: InputSignal<number> = input.required<number>();
  public readonly isGone: InputSignal<boolean> = input<boolean>(false);
  public readonly nameId: InputSignal<string | null> = input<string | null>(null);
  public readonly chatNameId: InputSignal<string | null> = input<string | null>(null);
  public readonly opened: OutputEmitterRef<void> = output<void>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly small: AvatarSize = AvatarSize.Small;
  protected readonly name: Signal<string> = computed(() => this.teammate()?.name ?? Resources.wakeTeammateName);
  protected readonly names: Signal<string> = computed(() => `${this.name()}${Resources.formatTodayOthers(this.others())}`);
  protected readonly time: Signal<string> = computed(() => Resources.formatAge(this.now() - Date.parse(this.at())));

  protected open(event: Event): void {
    const pressed = event.target instanceof Element ? event.target.closest(Resources.todayPressedSelector) : null;
    if (Object.isNull(pressed) || pressed.matches(Resources.todayOpenSelector))
      this.opened.emit();
  }
}
