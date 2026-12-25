/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { VirtualRowCopy } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";
import { CopiedPart } from "./copied-part";

export class CopiedRow implements VirtualRowCopy {
  private readonly read: () => readonly CopiedPart[];
  private known: readonly CopiedPart[] | null = null;

  public constructor(read: () => readonly CopiedPart[]) {
    this.read = read;
  }

  public get isCut(): boolean {
    return this.taken.includes(CopiedPart.missing);
  }

  public get text(): string {
    return this.parts.map(t => t.text).join(Resources.lineSeparator);
  }

  public get markdown(): string {
    return this.parts.reduce((text, part, index) => {
      const before = this.parts[index - 1];
      if (Object.isUndefined(before))
        return part.markdown;
      return `${text}${before.isBlock || part.isBlock ? Resources.paragraphSeparator : Resources.lineSeparator}${part.markdown}`;
    }, String.empty);
  }

  private get parts(): readonly CopiedPart[] {
    return this.taken.filter(t => t.markdown.length > 0);
  }

  private get taken(): readonly CopiedPart[] {
    this.known ??= this.read();
    return this.known;
  }
}
