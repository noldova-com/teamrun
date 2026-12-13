/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type InputSignal, input } from "@angular/core";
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

  protected iconOf(type: NodeType): string | null {
    return type.icon ?? (Object.isNull(this.colorOf(type)) ? null : Resources.organizationTypeDefaultIcon);
  }

  protected cssOf(type: NodeType): string | null {
    return ColorChoices.toCss(this.colorOf(type));
  }

  private colorOf(type: NodeType): string | null {
    const color = this.color();
    return Object.isUndefined(color) ? type.color : color;
  }
}
