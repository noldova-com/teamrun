/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, computed, type InputSignal, input, type Signal } from "@angular/core";
import type { NodeType } from "@noldova/teamrun.protocol";
import { ColorChoices } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";

@Component({
  selector: "nol-teamrun-organization-type-icon",
  templateUrl: "./organization-type-icon.component.html",
  styleUrl: "./organization-type-icon.component.css"
})
export class OrganizationTypeIconComponent {
  public readonly type: InputSignal<NodeType | null> = input.required<NodeType | null>();
  public readonly color: InputSignal<string | null | undefined> = input<string | null | undefined>(undefined);

  protected readonly shownColor: Signal<string | null> = computed(() => {
    const color = this.color();
    if (!Object.isUndefined(color))
      return color;
    const type = this.type();
    return Object.isNull(type) ? null : type.color;
  });
  protected readonly icon: Signal<string | null> = computed(() => {
    const type = this.type();
    if (Object.isNull(type))
      return null;
    return type.icon ?? (Object.isNull(this.shownColor()) ? null : Resources.organizationTypeDefaultIcon);
  });
  protected readonly css: Signal<string | null> = computed(() => ColorChoices.toCss(this.shownColor()));
}
