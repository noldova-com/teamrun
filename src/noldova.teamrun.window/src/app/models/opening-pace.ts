/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";

import { Resources } from "../../resources";
import type { PaintPacerService } from "../services/paint-pacer.service";

export class OpeningPace {
  private readonly pacer: PaintPacerService;
  private readonly drawn: WritableSignal<number> = signal(Number.POSITIVE_INFINITY);
  private stopWaiting: () => void = () => undefined;
  private stopListening: () => void = () => undefined;

  public constructor(pacer: PaintPacerService) {
    this.pacer = pacer;
  }

  public get limit(): Signal<number> {
    return this.drawn;
  }

  public begin(viewHeight: number, count: () => number, beforeMore: () => void): void {
    this.stop();
    this.drawn.set(Math.ceil(viewHeight / Resources.lowestPartHeight));
    this.drawMore(count, beforeMore);
  }

  public finishOnInput(page: Document, beforeRest: () => void): void {
    const listening = new AbortController();
    for (const type of Resources.viewMoveEvents)
      page.addEventListener(type, () => {
        beforeRest();
        this.finish();
      }, { capture: true, passive: true, signal: listening.signal });
    this.stopListening = (): void => listening.abort();
  }

  public finish(): void {
    this.stop();
    this.drawn.set(Number.POSITIVE_INFINITY);
  }

  private stop(): void {
    this.stopWaiting();
    this.stopListening();
  }

  private drawMore(count: () => number, beforeMore: () => void): void {
    this.stopWaiting = this.pacer.afterPaint(() => {
      beforeMore();
      this.drawn.update(t => t + Resources.partsPerFrame);
      if (this.drawn() < count())
        this.drawMore(count, beforeMore);
      else
        this.finish();
    });
  }
}
