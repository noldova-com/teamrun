/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class ListPlace {
  private readonly host: HTMLElement;
  private readonly parts: string;
  private readonly roomProperty: string;
  private pointed: HTMLElement | null = null;
  private kept: HTMLElement | null = null;
  private scroll: number = 0;
  private offset: number = 0;
  private wasHidden: boolean = false;
  private room: number = 0;

  public constructor(host: HTMLElement, parts: string, roomProperty: string) {
    this.host = host;
    this.parts = parts;
    this.roomProperty = roomProperty;
  }

  public point(target: EventTarget | null): void {
    this.pointed = target instanceof Element ? target.closest<HTMLElement>(this.parts) : null;
    this.see();
  }

  public leave(): void {
    this.pointed = null;
    this.setRoom(0);
    this.see();
  }

  public see(): void {
    if (this.host.clientHeight === 0)
      return;
    if (this.room > 0) {
      const below = this.host.scrollHeight - this.host.clientHeight - this.host.scrollTop;
      this.setRoom(this.host.scrollTop > 0 ? Math.max(0, Math.ceil(this.room - below)) : 0);
    }
    this.keep(this.pointed?.isConnected === true ? this.pointed : this.host.scrollTop > 0 ? this.firstShown() : null);
  }

  public keep(part: HTMLElement | null): void {
    this.wasHidden = false;
    this.kept = part;
    this.scroll = this.host.scrollTop;
    this.offset = Object.isNull(part) ? 0 : this.scroll + this.topOf(part);
  }

  public hold(): void {
    if (this.host.clientHeight === 0) {
      this.wasHidden = true;
      return;
    }
    if (this.kept?.isConnected === true) {
      // Resize can precede the scroll event. Hiding or shortening the list can also reset its scroll.
      const scroll = this.host.scrollTop;
      const end = this.host.scrollHeight - this.host.clientHeight;
      const clamped = this.scroll > end && scroll === end;
      const shift = scroll + this.topOf(this.kept) - this.offset;
      const wanted = (this.wasHidden || clamped ? this.scroll : scroll) + shift;
      if (!Object.isNull(this.pointed) || this.room > 0)
        this.setRoom(this.roomFor(wanted));
      this.host.scrollTop = wanted;
    }
    this.see();
  }

  public reset(): void {
    this.kept = null;
    this.setRoom(0);
    this.host.scrollTop = 0;
  }

  private roomFor(wanted: number): number {
    const shown = this.host.clientHeight;
    this.setRoom(shown);
    const missing = wanted + shown - (this.host.scrollHeight - shown);
    return missing > 0 ? Math.ceil(missing) + 1 : 0;
  }

  private setRoom(room: number): void {
    this.room = room;
    this.host.style.setProperty(this.roomProperty, `${room}px`);
  }

  private firstShown(): HTMLElement | null {
    const top = this.host.getBoundingClientRect().top;
    return [...this.host.querySelectorAll<HTMLElement>(this.parts)].find(t => t.getBoundingClientRect().bottom > top) ?? null;
  }

  private topOf(part: HTMLElement): number {
    return part.getBoundingClientRect().top - this.host.getBoundingClientRect().top;
  }
}
