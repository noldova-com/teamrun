/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type WritableSignal, signal } from "@angular/core";

import { InlineTerminalComponent } from "../../src/app/components/inline-terminal/inline-terminal.component";
import { ChatTerminals } from "../../src/app/services/chat-terminals";

@Component({
  selector: "nol-test-inline-terminal",
  imports: [InlineTerminalComponent],
  template: `<nol-teamrun-inline-terminal [owner]="owner" messageId="m1" site="text" [block]="block()" />`
})
export class InlineTerminalHost {
  public readonly owner: string = ChatTerminals.ownerFor("c1");
  public readonly block: WritableSignal<number> = signal(0);
}
