/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { untracked } from "@angular/core";

import "@noldova/context.core";

export class ListTrace {
  private readonly traced: Record<string, unknown>;
  private readonly began: number = performance.now();
  private readonly lines: string[] = [];
  public readonly observer: MutationObserver;

  public constructor(traced: Record<string, unknown>, root: HTMLElement) {
    this.traced = traced;
    for (const name of ["show", "scrollTo", "onScroll", "settle", "correct", "resolve"])
      this.record(traced, name, args => args.join(", "));
    this.record(traced, "measure", args => (args[0] as readonly ResizeObserverEntry[]).map(t => `${t.target.getAttribute("data-nol-row") ?? "viewport"}: ${t.contentRect.height}`)
      .join(", "));
    let cache: Record<string, unknown> | undefined;
    try {
      cache = (this.read("state") as Record<string, unknown> | undefined)?.["cache"] as Record<string, unknown> | undefined;
    }
    catch {
      cache = undefined;
    }
    this.record(cache, "receive", args => `page ${String(args[0])}`);
    this.observer = new MutationObserver(changes => {
      for (const change of changes) {
        const added = ListTrace.slots(change.addedNodes);
        const removed = ListTrace.slots(change.removedNodes);
        if (added !== "" || removed !== "")
          this.note(() => `slots added [${added}], removed [${removed}]`);
      }
    });
    this.observer.observe(root, { childList: true, subtree: true });
  }

  public text(): string {
    return this.lines.join("\n");
  }

  private static slots(nodes: NodeList): string {
    return [...nodes].filter((t): t is HTMLElement => t instanceof HTMLElement && t.classList.contains("nol-virtual-list-slot"))
      .map(t => t.getAttribute("data-nol-row")).join(", ");
  }

  private note(line: () => string): void {
    if (this.lines.length >= 500)
      return;
    try {
      this.lines.push(`${Math.round(performance.now() - this.began)} ms ${untracked(line)}`);
    }
    catch (error) {
      this.lines.push(`${Math.round(performance.now() - this.began)} ms the trace couldn't record: ${String(error)}`);
    }
  }

  private read(name: string): unknown {
    const value = this.traced[name];

    return typeof value === "function" ? (value as () => unknown).call(this.traced) : value;
  }

  private where(): string {
    const anchor = this.traced["anchor"] as Record<string, unknown> | undefined;
    const at = `${String(anchor?.["index"])} + ${String(anchor?.["distance"])}`;

    return `top ${String(this.read("scrollTop"))}, pending ${String(this.read("pendingTop"))}, dom ${String(this.read("domTop"))}, anchor ${at}`;
  }

  private record(target: Record<string, unknown> | undefined, name: string, describe: (args: unknown[]) => string): void {
    const original = target?.[name];
    if (Object.isUndefined(target) || typeof original !== "function") {
      this.note(() => `the trace skips ${name}, which the list doesn't have`);

      return;
    }
    target[name] = (...args: unknown[]): unknown => {
      const result: unknown = original.apply(target, args);
      this.note(() => `${name}(${describe(args)}): ${this.where()}`);

      return result;
    };
  }
}
