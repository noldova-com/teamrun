/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../src/resources";
import { Required } from "./required.fixture";

export class RequestList {
  public readonly host: HTMLElement = document.createElement("div");
  public readonly viewport: HTMLElement = document.createElement("div");
  public isAtEnd: boolean = true;

  public constructor(rows: number, isDrawn: boolean = true) {
    this.viewport.className = Resources.listViewportSelector.slice(1);
    this.viewport.style.cssText = "height: 200px; overflow-y: auto";
    if (isDrawn) {
      const list = document.createElement("div");
      list.className = Resources.listRowsSelector.slice(1);
      this.viewport.append(list);
      for (let i = 0; i < rows; i++)
        this.add(50);
    }
    this.host.append(this.viewport);
    document.body.append(this.host);
    this.viewport.scrollTop = this.viewport.scrollHeight;
  }

  public get list(): HTMLElement {
    return Required.of(this.viewport.querySelector<HTMLElement>(Resources.listRowsSelector));
  }

  public get room(): string {
    return this.host.style.getPropertyValue(Resources.requestRoomProperty);
  }

  public get over(): string {
    return this.host.style.getPropertyValue(Resources.requestOverProperty);
  }

  public get givesRoom(): boolean {
    return this.host.classList.contains(Resources.requestRoomClass);
  }

  public add(height: number): HTMLElement {
    const row = document.createElement("div");
    row.setAttribute("data-nol-row", "");
    row.style.height = `${height}px`;
    this.list.append(row);
    return row;
  }

  public press(key: string, at: Element = this.viewport, held: KeyboardEventInit = {}): void {
    at.dispatchEvent(new KeyboardEvent("keydown", { ...held, key, bubbles: true, cancelable: true }));
  }

  public wheel(deltaY: number, at: Element = this.viewport, held: WheelEventInit = {}): void {
    at.dispatchEvent(new WheelEvent("wheel", { ...held, deltaY, bubbles: true, cancelable: true }));
  }

  public hold(tag: string, style: string = ""): HTMLElement {
    const part = document.createElement(tag);
    part.style.cssText = style;
    Required.of(this.list.lastElementChild).append(part);
    return part;
  }

  public release(): void {
    this.host.remove();
  }
}
