/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class SelectChoice {
  private static readonly OPTION: string = ".nol-select-option";

  public static offered(): string[] {
    return PartReads.texts(document, SelectChoice.OPTION);
  }

  public static async chooseAsync(button: HTMLElement, label: string): Promise<string[]> {
    await userEvent.click(button);
    await Wait.until(() => expect(SelectChoice.offered().length).toBeGreaterThan(0));
    const offered = SelectChoice.offered();
    await userEvent.click(Required.of([...document.querySelectorAll<HTMLElement>(SelectChoice.OPTION)].find(t => t.textContent?.trim() === label)));
    await Wait.until(() => expect(SelectChoice.offered()).toEqual([]));
    return offered;
  }
}
