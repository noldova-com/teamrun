/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ToolCallCards {
  private static readonly cardSelector: string = "nol-tool-call";
  private static readonly inputSelector: string = ".nol-tool-call-input";
  private static readonly outputSelector: string = ".nol-tool-call-output";
  private static readonly tokenSelector: string = ".nol-code-line > [class^='nol-code-']";
  private readonly root: HTMLElement;

  public constructor(root: HTMLElement) {
    this.root = root;
  }

  public static tokensOf(part: Element | null): number {
    return part?.querySelectorAll(ToolCallCards.tokenSelector).length ?? 0;
  }

  public cards(): readonly HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(ToolCallCards.cardSelector)];
  }

  public outputOf(index: number): HTMLElement | null {
    return this.cards()[index]?.querySelector<HTMLElement>(ToolCallCards.outputSelector) ?? null;
  }

  public coloredInputs(): readonly boolean[] {
    return this.cards().map(t => ToolCallCards.tokensOf(t.querySelector(ToolCallCards.inputSelector)) > 0);
  }
}
