/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DebugElement } from "@angular/core";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { MarkdownSelection, VirtualListComponent, VirtualRowCopy, VirtualRowDirective } from "@noldova/ui.components.angular";

import { CopiedRowPair } from "./copied-row-pair.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

export class CopiedRows {
  private static readonly closed: string = "closed";
  private static readonly missing: string = "missing";
  private static readonly hidden: VirtualRowCopy = new VirtualRowCopy("");
  private readonly host: DebugElement;

  public constructor(host: DebugElement) {
    this.host = host;
  }

  public drawn(leftOut: string | null = null): readonly CopiedRowPair[] {
    const selection = Required.of(getSelection());
    const holes = Object.isNull(leftOut) ? [] : [...PartReads.elementOf(this.host.nativeElement).querySelectorAll(leftOut)].map(t => {
      const mark = document.createComment(String.empty);
      t.replaceWith(mark);
      return { mark, element: t };
    });
    const pairs = this.slots().map(slot => {
      selection.setBaseAndExtent(slot, 0, slot, slot.childNodes.length);
      const range = selection.getRangeAt(0);
      const markdown = Object.isNull(slot.querySelector("details:not([open])")) ? MarkdownSelection.textOf(range) : CopiedRows.closed;
      return new CopiedRowPair(Required.of(slot.dataset["nolRow"]), selection.toString(), markdown);
    });
    selection.removeAllRanges();
    holes.reverse().forEach(({ mark, element }) => mark.replaceWith(element));
    return pairs;
  }

  public undrawnAsync(): Promise<readonly CopiedRowPair[]> {
    return Promise.all(this.slots().map(async slot => {
      const row = Required.of(slot.dataset["nolRow"]);
      const copy = await this.copyOfAsync(Number(row));
      const markdown = Object.isNull(slot.querySelector("details:not([open])")) ? copy?.markdown ?? CopiedRows.missing : CopiedRows.closed;
      return new CopiedRowPair(row, copy?.text ?? CopiedRows.missing, markdown);
    }));
  }

  private async copyOfAsync(row: number): Promise<VirtualRowCopy | null> {
    const source = this.host.query(By.directive(VirtualListComponent)).injector.get(VirtualListComponent).source();
    const rows = Required.of(this.host.query(By.css(".nol-virtual-list-row > *"))).injector.get(VirtualRowDirective);
    const item: unknown = source.knownAt(row) ?? (await source.readAsync(row, row + 1, new AbortController().signal))[0];
    return rows.hidden()(item) ? CopiedRows.hidden : Required.of(rows.copied())(item);
  }

  private slots(): readonly HTMLElement[] {
    return [...PartReads.elementOf(this.host.nativeElement).querySelectorAll<HTMLElement>(".nol-virtual-list-slot")];
  }
}
