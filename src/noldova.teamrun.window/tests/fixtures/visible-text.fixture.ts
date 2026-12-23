/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TextEdges } from "./text-edges.fixture";

export class VisibleText {
  public static edgesOf(element: HTMLElement): TextEdges {
    return VisibleText.measure(element, t => element.prepend(t));
  }

  public static lastEdgesOf(element: HTMLElement): TextEdges {
    return VisibleText.measure(element, t => element.append(t));
  }

  private static measure(element: HTMLElement, place: (probe: HTMLElement) => void): TextEdges {
    const probe = element.ownerDocument.createElement("span");
    probe.style.cssText = "display: inline-block; width: 0; height: 1cap;";
    place(probe);
    const { top, bottom } = probe.getBoundingClientRect();
    probe.remove();

    return new TextEdges(top, bottom);
  }
}
