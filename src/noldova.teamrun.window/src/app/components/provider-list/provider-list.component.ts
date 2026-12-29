/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NgTemplateOutlet } from "@angular/common";
import { Component, input, type InputSignal, signal, type TemplateRef, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { ChipComponent, ChipKind, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { UsageLevel } from "../../enums/usage-level";
import type { ProviderFoundRow } from "../../models/provider-found-row";
import type { ProviderListGroup } from "../../models/provider-list-group";
import type { ProviderRow } from "../../models/provider-row";
import type { ResetChoice } from "../../models/reset-choice";
import type { ResetNote } from "../../models/reset-note";

@Component({
  selector: "nol-teamrun-provider-list",
  imports: [ChipComponent, NgTemplateOutlet, TooltipDirective],
  templateUrl: "./provider-list.component.html",
  styleUrls: ["../settings-view.css", "./provider-list.component.css"]
})
export class ProviderListComponent {
  public readonly label: InputSignal<string> = input.required<string>();
  public readonly groups: InputSignal<readonly ProviderListGroup[]> = input<readonly ProviderListGroup[]>([]);
  public readonly lowerGroups: InputSignal<readonly ProviderListGroup[]> = input<readonly ProviderListGroup[]>([]);
  public readonly lowerLabel: InputSignal<string> = input<string>("");
  public readonly lowerId: InputSignal<string> = input<string>("");
  public readonly lowerShown: InputSignal<boolean> = input<boolean>(true);
  public readonly between: InputSignal<TemplateRef<unknown> | null> = input<TemplateRef<unknown> | null>(null);
  public readonly empty: InputSignal<string> = input.required<string>();
  public readonly rowStep: InputSignal<TemplateRef<{ $implicit: ProviderRow }> | null> = input<TemplateRef<{ $implicit: ProviderRow }> | null>(null);
  public readonly rowTools: InputSignal<TemplateRef<{ $implicit: ProviderRow }> | null> = input<TemplateRef<{ $implicit: ProviderRow }> | null>(null);
  public readonly rowActions: InputSignal<TemplateRef<{ $implicit: ProviderRow }> | null> = input<TemplateRef<{ $implicit: ProviderRow }> | null>(null);
  public readonly asking: InputSignal<string | null> = input<string | null>(null);
  public readonly question: InputSignal<string> = input<string>("");
  public readonly danger: InputSignal<boolean> = input<boolean>(true);
  public readonly resetAction: InputSignal<TemplateRef<{ $implicit: ResetChoice }> | null> = input<TemplateRef<{ $implicit: ResetChoice }> | null>(null);
  public readonly resetNotes: InputSignal<ReadonlyMap<string, ResetNote>> = input<ReadonlyMap<string, ResetNote>>(new Map<string, ResetNote>());
  public readonly kindActions: InputSignal<TemplateRef<{ $implicit: ProviderListGroup }> | null> = input<TemplateRef<{ $implicit: ProviderListGroup }> | null>(null);
  public readonly kindFooter: InputSignal<TemplateRef<{ $implicit: ProviderListGroup }> | null> = input<TemplateRef<{ $implicit: ProviderListGroup }> | null>(null);
  public readonly foundActions: InputSignal<TemplateRef<{ $implicit: ProviderFoundRow }> | null> = input<TemplateRef<{ $implicit: ProviderFoundRow }> | null>(null);

  protected readonly resources: typeof Resources = Resources;
  protected readonly chips: typeof ChipKind = ChipKind;
  protected readonly levels: typeof UsageLevel = UsageLevel;
  protected readonly openResets: WritableSignal<ReadonlySet<string>> = signal(new Set());

  public static questionIdOf(providerId: string): string {
    return `nol-teamrun-question-${providerId}`;
  }

  protected toggleResets(providerId: string): void {
    this.openResets.update(t => t.has(providerId) ? new Set([...t].filter(u => u !== providerId)) : new Set([...t, providerId]));
  }

  protected questionId(row: ProviderRow): string {
    return ProviderListComponent.questionIdOf(row.provider.id);
  }
}
