/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProfileNode } from "./profile.node.ts";

export class SampledNode {
  public readonly node: ProfileNode;
  public readonly milliseconds: number;

  public constructor(node: ProfileNode, milliseconds: number) {
    this.node = node;
    this.milliseconds = milliseconds;
  }
}
