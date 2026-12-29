/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PersonFlag } from "@noldova/teamrun.protocol";

import type { PersonFlagStoreService } from "../../src/app/services/person-flag-store.service";
import { Resources } from "../../src/resources";
import { Required } from "./required.fixture";

export class AnsweredBox {
  private readonly store: PersonFlagStoreService;
  private readonly isToldFirst: boolean;
  private readonly isShownTwice: boolean;
  private texts: readonly string[] = [""];
  private index: number = 0;

  public constructor(store: PersonFlagStoreService, isToldFirst: boolean, isShownTwice: boolean) {
    this.store = store;
    this.isToldFirst = isToldFirst;
    this.isShownTwice = isShownTwice;
  }

  public get text(): string {
    return Required.of(this.texts[this.index]);
  }

  public get answered(): readonly string[] {
    return this.store.answeredIn("c1", this.text).map(t => t.id);
  }

  public answer(flag: PersonFlag): readonly string[] {
    this.store.answer(flag, this.text);
    return this.edit(`${this.text}${Resources.formatFlagQuote(flag)}\n`);
  }

  public edit(text: string): readonly string[] {
    const before = this.text;
    this.store.dropRemoved("c1", before, text);
    this.showTwice(before, text);
    this.texts = [...this.texts.slice(0, this.index + 1), text];
    this.index++;
    return this.answered;
  }

  public undo(steps: number = 1): readonly string[] {
    return this.move(-steps);
  }

  public redo(steps: number = 1): readonly string[] {
    return this.move(steps);
  }

  private move(steps: number): readonly string[] {
    const before = this.text;
    this.index += steps;
    if (this.isToldFirst) {
      this.store.dropRemoved("c1", before, this.text);
      this.showTwice(before, this.text);
    }
    this.store.takeUp("c1", this.text, steps > 0);
    this.showTwice(this.isToldFirst ? this.text : before, this.text);
    return this.answered;
  }

  private showTwice(before: string, text: string): void {
    if (this.isShownTwice)
      this.store.takeArrived("c1", this.store.answeredIn("c1", text), before, text);
  }
}
