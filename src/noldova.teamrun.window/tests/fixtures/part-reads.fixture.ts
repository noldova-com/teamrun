/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { PartReadError } from "./part-read-error.fixture";

export class PartReads {
  public static elementOf(found: unknown): HTMLElement {
    if (!(found instanceof HTMLElement))
      throw new PartReadError("The part the spec reads isn't an element.");
    return found;
  }

  public static buttonOf(found: unknown): HTMLButtonElement {
    if (!(found instanceof HTMLButtonElement))
      throw new PartReadError("The part the spec reads isn't a button.");
    return found;
  }

  public static inputOf(found: unknown): HTMLInputElement {
    if (!(found instanceof HTMLInputElement))
      throw new PartReadError("The part the spec reads isn't an input.");
    return found;
  }

  public static imageOf(found: unknown): HTMLImageElement {
    if (!(found instanceof HTMLImageElement))
      throw new PartReadError("The part the spec reads isn't an image.");
    return found;
  }

  public static one(root: ParentNode, selector: string): HTMLElement {
    const found = root.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new PartReadError(`The part shows no ${selector}.`);
    return found;
  }

  public static text(root: ParentNode, selector: string): string | undefined {
    return root.querySelector(selector)?.textContent?.trim();
  }

  public static texts(root: ParentNode, selector: string): string[] {
    return [...root.querySelectorAll(selector)].map(t => t.textContent?.trim() ?? "");
  }

  public static labelsOf(root: ParentNode, selector: string): string[] {
    return [...root.querySelectorAll(selector)].map(t => (t.textContent ?? "").replace(t.querySelector(".material-symbols-rounded")?.textContent ?? "", "").trim());
  }
}
