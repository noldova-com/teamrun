/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SlowDoubleClick } from "./slow-double-click.fixture";

export class ChatNameWalk {
  public static readonly previews: readonly boolean[] = [true, true, false, false, false, true, false];

  private readonly context: FakeWindowPartContext;

  public constructor(context: FakeWindowPartContext) {
    this.context = context;
  }

  public async openAsync(name: HTMLElement): Promise<readonly unknown[]> {
    const before = this.context.openedDocuments.length;
    await userEvent.click(name);
    await userEvent.dblClick(name);
    name.focus();
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
    await SlowDoubleClick.onAsync(name, () => name.remove());
    const opened = this.context.openedDocuments.slice(before);
    return [opened.map(t => t.options?.preview), [...new Set(opened.map(t => t.instance))]];
  }
}
