/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentRef, createComponent, EnvironmentInjector, inject, Injectable, Injector, type Type, untracked } from "@angular/core";
import "@noldova/context.core";

import type { ICopiedLine } from "../interfaces/i-copied-line";
import { CopiedPart } from "../models/copied-part";

@Injectable()
export class CopiedLinesService {
  private readonly environment: EnvironmentInjector = inject(EnvironmentInjector);
  private readonly injector: Injector = inject(Injector);
  private readonly lines: Map<Type<ICopiedLine>, Map<string, ComponentRef<ICopiedLine>>> = new Map();

  public of(type: Type<ICopiedLine>, inputs: ReadonlyMap<string, unknown>): readonly CopiedPart[] {
    return untracked(() => {
      const line = this.lineOf(type, [...inputs.keys()].join());
      inputs.forEach((value, name) => line.setInput(name, value));
      return line.instance.copiedParts().map(t => CopiedPart.of(t));
    });
  }

  public release(): void {
    this.lines.forEach(t => t.forEach(u => u.destroy()));
    this.lines.clear();
  }

  private lineOf(type: Type<ICopiedLine>, inputs: string): ComponentRef<ICopiedLine> {
    const known = this.lines.get(type)?.get(inputs);
    if (!Object.isUndefined(known))
      return known;
    if (this.lines.size === 0)
      queueMicrotask(() => this.release());
    const line = createComponent(type, { environmentInjector: this.environment, elementInjector: this.injector });
    this.lines.set(type, (this.lines.get(type) ?? new Map<string, ComponentRef<ICopiedLine>>()).set(inputs, line));
    return line;
  }
}
