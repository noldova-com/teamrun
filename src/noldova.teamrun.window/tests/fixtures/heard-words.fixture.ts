/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { Required } from "./required.fixture";

export class HeardWords {
  private static readonly TEXT_ROLE: string = "StaticText";

  public static async readAsync(): Promise<readonly string[]> {
    const { frameTree } = await cdp().send("Page.getFrameTree");
    const [address] = window.location.href.split("#");
    const { frame } = Required.of([frameTree, ...frameTree.childFrames ?? []].find(t => t.frame.url === address));
    const { nodes } = await cdp().send("Accessibility.getFullAXTree", { frameId: frame.id });
    return nodes.filter(t => !t.ignored && t.role?.value === HeardWords.TEXT_ROLE).map(t => String(t.name?.value ?? String.empty));
  }
}
