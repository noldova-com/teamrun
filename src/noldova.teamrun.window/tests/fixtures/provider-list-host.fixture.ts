/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";

import { AuthStatus, DiscoveredProfile, Provider } from "@noldova/teamrun.protocol";

import { ProviderListComponent } from "../../src/app/components/provider-list/provider-list.component";
import { UsageLevel } from "../../src/app/enums/usage-level";
import { ProviderFoundRow } from "../../src/app/models/provider-found-row";
import { ProviderListGroup } from "../../src/app/models/provider-list-group";
import { ProviderRow } from "../../src/app/models/provider-row";
import { UsageMeter } from "../../src/app/models/usage-meter";
import { SampleData } from "./sample-data.fixture";

@Component({
  selector: "nol-test-provider-list",
  imports: [ProviderListComponent],
  template: `
    <div style="inline-size: 50rem">
      <nol-teamrun-provider-list label="Your providers" empty="None yet." [groups]="groups()" [lowerGroups]="lowerGroups()"
        lowerLabel="Disabled" lowerId="test-lower" [lowerShown]="lowerShown()" [between]="between" [asking]="asking()" question="Remove it?"
        [rowStep]="step" [rowActions]="actions" [kindActions]="kindActionsShown() ? kindMenu : null" [foundActions]="foundMenu" />
    </div>
    <ng-template #between><p class="test-between">Between</p></ng-template>
    <ng-template #step let-row><button type="button" class="test-step">Sign in {{ row.provider.label }}</button></ng-template>
    <ng-template #actions let-row><button type="button" class="test-menu">Menu {{ row.provider.label }}</button></ng-template>
    <ng-template #kindMenu let-group><button type="button" class="test-kind">Add {{ group.name }}</button></ng-template>
    <ng-template #foundMenu let-row><button type="button" class="test-found">Add {{ row.profile.label }}</button></ng-template>
  `
})
export class ProviderListHost {
  public readonly groups: WritableSignal<readonly ProviderListGroup[]> = signal([]);
  public readonly lowerGroups: WritableSignal<readonly ProviderListGroup[]> = signal([]);
  public readonly lowerShown: WritableSignal<boolean> = signal(false);
  public readonly asking: WritableSignal<string | null> = signal(null);
  public readonly kindActionsShown: WritableSignal<boolean> = signal(false);

  public static row(id: string, label: string, failed: boolean = false, sameAccountAs: string | null = null): ProviderRow {
    const provider = new Provider(id, "codex", label, `D:\\profiles\\${id}`, failed ? AuthStatus.Error : AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp,
      failed ? "Not logged in." : null, SampleData.timestamp);
    return new ProviderRow(provider, failed ? "Error" : "Signed in", "nol-teamrun-status-dot", failed ? "Not logged in." : "me@example.com", "", false, failed, failed,
      null, sameAccountAs, "Pro", [new UsageMeter("5h", 40, "40%", UsageLevel.Warning, "Five hours")], null, null, null);
  }

  public static provider(id: string, label: string, enabled: boolean = true): Provider {
    return new Provider(id, "codex", label, `D:\\profiles\\${id}`, AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null, SampleData.timestamp, enabled);
  }

  public static found(plan: string | null = "Plus"): ProviderFoundRow {
    return new ProviderFoundRow(new DiscoveredProfile("codex", "D:\\profiles\\found", "Found", false, AuthStatus.LoggedIn), "Found", "Not added", "nol-teamrun-status-dot",
      "you@example.com", "", true, plan);
  }

  public static group(rows: readonly ProviderRow[], found: readonly ProviderFoundRow[] = []): ProviderListGroup {
    return new ProviderListGroup("codex", "Codex", rows, found);
  }
}
