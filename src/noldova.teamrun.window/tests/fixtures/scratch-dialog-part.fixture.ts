/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";
import { Wait } from "./wait.fixture";

export class ScratchDialogPart {
  private static readonly DIALOG: string = "nol-teamrun-scratch-dialog";

  public static get isOpen(): boolean {
    return !Object.isNull(document.querySelector(ScratchDialogPart.DIALOG));
  }

  public static element(): HTMLElement {
    return PartReads.one(document, ScratchDialogPart.DIALOG);
  }

  public static async countedAsync(): Promise<void> {
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-summary, .nol-teamrun-scratch-empty")).toBeDefined());
    await Wait.until(() => expect(ScratchDialogPart.element().textContent).not.toMatch(/so far|Counting/u));
  }

  public static read(selector: string): string | undefined {
    return PartReads.text(ScratchDialogPart.element(), selector);
  }

  public static rows(): string[] {
    return [...ScratchDialogPart.element().querySelectorAll(".nol-teamrun-scratch-item")]
      .map(t => [".nol-teamrun-scratch-label", ".nol-teamrun-scratch-size", ".nol-teamrun-scratch-changed"].map(u => PartReads.text(t, u)).join(" | "));
  }

  public static box(label: string): HTMLInputElement {
    return Required.of([...ScratchDialogPart.element().querySelectorAll<HTMLInputElement>("input[type=checkbox]")]
      .find(t => (t.getAttribute("aria-label") ?? t.closest("label")?.textContent?.trim()) === label));
  }

  public static button(name: string): HTMLButtonElement {
    return PartReads.buttonOf(ScratchDialogPart.element().querySelector(`.nol-teamrun-${name}`));
  }

  public static async pickAsync(...labels: readonly string[]): Promise<void> {
    for (const label of labels) {
      const before = [ScratchDialogPart.box(label).checked, ScratchDialogPart.read(".nol-teamrun-scratch-move")];
      ScratchDialogPart.box(label).click();
      await Wait.until(() => {
        expect(ScratchDialogPart.box(label).checked).toBe(!before[0]);
        expect(ScratchDialogPart.read(".nol-teamrun-scratch-move")).not.toBe(before[1]);
      });
    }
  }
}
