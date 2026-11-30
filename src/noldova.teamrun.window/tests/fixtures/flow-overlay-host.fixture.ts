/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";

import { FlowOverlayComponent } from "../../src/app/components/flow-overlay/flow-overlay.component";
import type { OrganizationFlow } from "../../src/app/models/organization-flow";

@Component({
  selector: "nol-test-flow-overlay",
  imports: [FlowOverlayComponent],
  template: `
    <div #canvas class="canvas" style="position: relative; width: 300px; height: 200px">
      <div data-flow-node="you" data-flow-shape="Root" style="position: absolute; left: 0; top: 0; width: 40px; height: 20px"></div>
      <div class="stem" style="position: absolute; left: calc(100% - 200px); top: 10px; width: 2px; height: 20px"></div>
      <div data-flow-node="leader" data-flow-parent="you" data-flow-shape="Stem" style="position: absolute; left: 60px; top: 30px; width: 100px; height: 40px"></div>
      <nol-teamrun-flow-overlay [container]="canvas" [flows]="flows()" [colors]="colors()" (arrived)="arrived.push($event)" (finished)="finished.push($event)" />
    </div>
  `
})
export class FlowOverlayHost {
  public readonly flows: WritableSignal<readonly OrganizationFlow[]> = signal([]);
  public readonly colors: WritableSignal<ReadonlyMap<string, string>> = signal(new Map());
  public readonly arrived: string[] = [];
  public readonly finished: string[] = [];
}
