/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { By } from "@angular/platform-browser";
import { MessageComponent } from "@noldova/ui.components.angular";

import { HistoryMessageComponent } from "../../src/app/components/history-message/history-message.component";
import { HistoryView } from "./history-view.fixture";
import { OpeningFrame } from "./opening-frame.fixture";

export class OpeningFrames {
  private static readonly paragraphs: string = ".nol-markdown-paragraph";
  private static readonly layoutPasses: number = 5;
  private readonly view: HistoryView;
  private readonly messageId: string;

  public constructor(view: HistoryView, messageId: string) {
    this.view = view;
    this.messageId = messageId;
  }

  public async recordAsync(open: () => Promise<void>): Promise<readonly OpeningFrame[]> {
    const frames: OpeningFrame[] = [];
    const boxes = OpeningFrames.nestedBoxes();
    const observers: ResizeObserver[] = [];
    let latest: readonly OpeningFrame[] = [];
    const readFrom = (pass: number): void => {
      const box = boxes[pass];
      if (Object.isUndefined(box))
        return;
      const observer = new ResizeObserver(() => {
        latest = this.frame();
        readFrom(pass + 1);
      });
      observer.observe(box);
      observers.push(observer);
    };
    const endFrame = (): void => {
      observers.splice(0).forEach(t => t.disconnect());
      frames.push(...latest);
      latest = [];
    };
    let next = 0;
    const observeFrame = (): void => {
      endFrame();
      readFrom(0);
      next = requestAnimationFrame(observeFrame);
    };
    observeFrame();
    try {
      await open();
      await HistoryView.renderedFrameAsync();
    }
    finally {
      cancelAnimationFrame(next);
      endFrame();
      boxes[1]?.remove();
    }
    return frames;
  }

  public beginsAtEnd(): boolean {
    return this.view.fixture().debugElement.queryAll(By.directive(HistoryMessageComponent))
      .filter(t => t.injector.get(HistoryMessageComponent).message().id === this.messageId)
      .some(t => t.query(By.directive(MessageComponent)).injector.get(MessageComponent).fromEnd());
  }

  public frame(): readonly OpeningFrame[] {
    const shown = [...this.view.element().querySelectorAll(`[data-message-id="${this.messageId}"] ${OpeningFrames.paragraphs}`)];
    const last = shown.at(-1);
    const viewport = this.view.viewport();
    return Object.isUndefined(last) || Object.isNull(viewport) ? []
      : [new OpeningFrame(shown.length, last.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom)];
  }

  private static nestedBoxes(): readonly HTMLElement[] {
    const boxes: HTMLElement[] = [document.body];
    while (boxes.length < OpeningFrames.layoutPasses) {
      const box = document.createElement("div");
      box.style.cssText = "position: fixed; width: 1px; height: 1px; visibility: hidden;";
      boxes.at(-1)?.append(box);
      boxes.push(box);
    }
    return boxes;
  }
}
