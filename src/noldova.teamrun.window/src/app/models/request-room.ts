/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class RequestRoom {
  private readonly host: HTMLElement;
  private readonly follows: () => boolean;
  private readonly growth: MutationObserver = new MutationObserver(() => this.grow());
  private readonly moved: () => void = () => this.fit(false);
  private readonly wheeled: (event: WheelEvent) => void = (event: WheelEvent) => this.ask(event.deltaY > 0 && !event.ctrlKey && !event.defaultPrevented && !this.isInOwnScroll(event));
  private readonly pressed: (event: KeyboardEvent) => void = (event: KeyboardEvent) => this.ask(this.scrollsList(event));
  private wanted: number = 0;
  private given: number = 0;
  private anchor: Element | null = null;
  private end: number = 0;
  private part: number = 0;
  private isWatching: boolean = false;
  private keyed: readonly HTMLElement[] = [];

  public readonly viewport: HTMLElement;

  public constructor(host: HTMLElement, viewport: HTMLElement, follows: () => boolean) {
    this.host = host;
    this.viewport = viewport;
    this.follows = follows;
  }

  public want(height: number, isFree: boolean): void {
    this.lower();
    this.wanted = Math.ceil(height);
    this.fit(isFree);
  }

  public lift(height: number): void {
    if (!this.follows())
      return;
    const rest = Math.ceil(height) - this.given;
    this.viewport.style.translate = `0 ${-rest}px`;
    this.viewport.style.clipPath = `inset(${rest}px 0 0)`;
  }

  public stop(): void {
    this.lower();
    this.unwatch();
    this.give(0);
    this.host.style.removeProperty(Resources.requestOverProperty);
  }

  private lower(): void {
    this.viewport.style.translate = String.empty;
    this.viewport.style.clipPath = String.empty;
  }

  private fit(isFree: boolean, grown: number = 0): void {
    const rest = this.wanted - this.given;
    if (rest > 0 && (isFree || !this.follows()))
      this.give(this.wanted);
    else if (rest < 0)
      this.give(isFree ? this.wanted : this.given - Math.min(-rest, Math.floor(this.follows() ? grown : this.distance())));
    this.host.style.setProperty(Resources.requestOverProperty, `${Math.max(0, this.wanted - this.given)}px`);
    if (this.given === this.wanted)
      this.unwatch();
    else
      this.watch();
  }

  private give(room: number): void {
    if (room === this.given)
      return;
    this.given = room;
    this.host.style.setProperty(Resources.requestRoomProperty, `${room}px`);
    this.host.classList.toggle(Resources.requestRoomClass, room > 0);
  }

  private grow(): void {
    const grown = this.anchor?.isConnected === true ? Math.max(0, this.endFrom(this.anchor) - this.end + this.part) : 0;
    this.mark();
    this.part = grown % 1;
    if (grown >= 1)
      this.fit(this.given < this.wanted, grown);
  }

  private ask(isDown: boolean): void {
    if (isDown && this.given < this.wanted)
      this.fit(true);
  }

  private scrollsList(event: KeyboardEvent): boolean {
    const isHandled = event.currentTarget === this.viewport ? event.target !== this.viewport : event.defaultPrevented;
    if (isHandled || event.altKey || event.ctrlKey || event.shiftKey || !Resources.scrollDownKeys.includes(event.key) || this.isInOwnScroll(event))
      return false;
    const takers = event.key === " " ? `${Resources.keyTakersSelector}, ${Resources.spaceTakersSelector}` : Resources.keyTakersSelector;
    return !this.partsUnder(event).some(t => t.matches(takers));
  }

  private isInOwnScroll(event: Event): boolean {
    return this.partsUnder(event).some(t => t.scrollHeight > t.clientHeight && Resources.ownScrolls.includes(getComputedStyle(t).overflowY));
  }

  private partsUnder(event: Event): readonly Element[] {
    const path = event.composedPath();
    return path.slice(0, path.indexOf(this.viewport)).filter(t => t instanceof Element);
  }

  private distance(): number {
    return Math.max(0, this.viewport.scrollHeight - this.viewport.clientHeight - this.viewport.scrollTop);
  }

  private mark(): void {
    const top = this.viewport.getBoundingClientRect().top;
    this.anchor = [...this.viewport.querySelectorAll(Resources.listRowSelector)].find(t => t.getBoundingClientRect().bottom > top) ?? null;
    this.end = Object.isNull(this.anchor) ? 0 : this.endFrom(this.anchor);
  }

  private endFrom(row: Element): number {
    return Math.max(...[...this.viewport.querySelectorAll(Resources.listRowsSelector)].map(t => t.getBoundingClientRect().bottom)) - row.getBoundingClientRect().top;
  }

  private watch(): void {
    if (this.isWatching)
      return;
    this.mark();
    this.part = 0;
    this.isWatching = true;
    this.growth.observe(this.viewport, { attributes: true, characterData: true, childList: true, subtree: true });
    this.viewport.addEventListener("scroll", this.moved, { passive: true });
    this.viewport.addEventListener("wheel", this.wheeled, { passive: true });
    this.keyed = [this.viewport, ...[...this.viewport.children].filter(t => t instanceof HTMLElement)];
    this.keyed.forEach(t => t.addEventListener("keydown", this.pressed));
  }

  private unwatch(): void {
    this.isWatching = false;
    this.growth.disconnect();
    this.viewport.removeEventListener("scroll", this.moved);
    this.viewport.removeEventListener("wheel", this.wheeled);
    this.keyed.forEach(t => t.removeEventListener("keydown", this.pressed));
  }
}
