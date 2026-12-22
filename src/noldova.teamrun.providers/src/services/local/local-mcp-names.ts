/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LocalResources } from "./local-resources.js";

export class LocalMcpNames {
  private readonly taken: Set<string>;

  public constructor(taken: Iterable<string>) {
    this.taken = new Set(taken);
  }

  public static clean(name: string): string {
    return name.replace(LocalResources.mcpNamePattern, "_");
  }

  public take(name: string): string {
    const clean = LocalMcpNames.clean(name);
    let free = clean;
    for (let number = 2; this.taken.has(free); number += 1)
      free = LocalResources.formatMcpNumberedTool(clean, number);
    this.taken.add(free);
    return free;
  }
}
