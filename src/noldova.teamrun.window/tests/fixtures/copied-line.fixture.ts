/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import "@noldova/context.core";
import { MarkdownSelection } from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../src/app/interfaces/i-copied-line";
import { CopiedPart } from "../../src/app/models/copied-part";
import { CopiedRow } from "../../src/app/models/copied-row";
import { CopiedRowPair } from "./copied-row-pair.fixture";
import { PartReads } from "./part-reads.fixture";
import { Required } from "./required.fixture";

export class CopiedLine {
  private static readonly name: string = "line";

  public static copied(line: ComponentFixture<ICopiedLine>): CopiedRowPair {
    const row = new CopiedRow(() => line.componentInstance.copiedParts().map(t => CopiedPart.of(t)));
    return new CopiedRowPair(CopiedLine.name, row.text, row.markdown);
  }

  public static isCut(line: ComponentFixture<ICopiedLine>): boolean {
    return new CopiedRow(() => line.componentInstance.copiedParts().map(t => CopiedPart.of(t))).isCut;
  }

  public static drawn(line: ComponentFixture<ICopiedLine>, leftOut: string | null = null): CopiedRowPair {
    const root = PartReads.elementOf(line.nativeElement);
    const hidden = Object.isNull(leftOut) ? []
      : [...root.querySelectorAll<HTMLElement>(leftOut)].map(element => ({ element, mark: document.createComment(String.empty) }));
    hidden.forEach(({ element, mark }) => element.replaceWith(mark));
    const selection = Required.of(getSelection());
    selection.selectAllChildren(root);
    const pair = new CopiedRowPair(CopiedLine.name, selection.toString(), MarkdownSelection.textOf(selection.getRangeAt(0)));
    selection.removeAllRanges();
    hidden.toReversed().forEach(({ element, mark }) => mark.replaceWith(element));
    return pair;
  }
}
