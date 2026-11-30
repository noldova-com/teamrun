/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component } from "@angular/core";

import { InlineTerminalComponent } from "../../src/app/components/inline-terminal/inline-terminal.component";
import { InlineTerminalHost } from "./inline-terminal-host.fixture";

@Component({
  selector: "nol-test-inline-terminal-viewport",
  imports: [InlineTerminalComponent],
  template: `
    <div class="nol-virtual-list-viewport" style="height: 400px; overflow: hidden">
      <nol-teamrun-inline-terminal [owner]="owner" messageId="m1" site="text" [block]="block()" />
    </div>
  `
})
export class InlineTerminalViewportHost extends InlineTerminalHost {
}
