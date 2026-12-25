/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PartReads } from "./part-reads.fixture";
import { Wait } from "./wait.fixture";

export class ConfirmDialogPart {
  private static readonly DIALOG: string = "nol-teamrun-confirm-dialog";
  public readonly title: string | undefined;
  public readonly text: string;
  public readonly confirmLabel: string | undefined;
  public readonly otherLabel: string | undefined;
  public readonly isOpenedOnCancel: boolean;

  private constructor(root: HTMLElement) {
    this.title = PartReads.text(root, ".nol-dialog-title");
    this.text = root.textContent ?? "";
    this.confirmLabel = PartReads.text(root, ".nol-teamrun-confirm");
    this.otherLabel = PartReads.text(root, ".nol-teamrun-other");
    this.isOpenedOnCancel = document.activeElement === root.querySelector(".nol-teamrun-cancel");
  }

  public static get isOpen(): boolean {
    return !Object.isNull(document.querySelector(ConfirmDialogPart.DIALOG));
  }

  public static async openedAsync(): Promise<ConfirmDialogPart> {
    await Wait.until(() => expect(PartReads.text(document, `${ConfirmDialogPart.DIALOG} .nol-dialog-title`) ?? "").not.toBe(""));
    await Wait.until(() => expect(document.querySelector(ConfirmDialogPart.DIALOG)?.contains(document.activeElement)).toBe(true));
    return new ConfirmDialogPart(PartReads.one(document, ConfirmDialogPart.DIALOG));
  }

  public static async answerAsync(confirmed: boolean): Promise<void> {
    PartReads.one(document, `${ConfirmDialogPart.DIALOG} ${confirmed ? ".nol-teamrun-confirm" : ".nol-teamrun-cancel"}`).click();
    await ConfirmDialogPart.closedAsync();
  }

  public static answerOther(): void {
    PartReads.one(document, `${ConfirmDialogPart.DIALOG} .nol-teamrun-other`).click();
  }

  public static async closedAsync(): Promise<void> {
    await Wait.until(() => expect(ConfirmDialogPart.isOpen).toBe(false));
  }
}
