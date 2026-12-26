/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ListPlace {
  private readonly host: HTMLElement;
  private readonly parts: string;
  private readonly roomProperty: string;
  private pointed: HTMLElement | null = null;
  private kept: HTMLElement | null = null;
  private top: number = 0;
  private heldScroll: number | null = null;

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
    if (!Object.isNull(this.heldScroll) && this.host.scrollTop !== this.heldScroll)
      this.setRoom(0);
    if (this.host.clientHeight > 0)
      this.keep(this.pointed?.isConnected === true ? this.pointed : this.host.scrollTop > 0 ? this.firstShown() : null);
  }

  public keep(part: HTMLElement | null): void {
    this.kept = part;
    this.top = Object.isNull(part) ? 0 : this.topOf(part);
  }

  public hold(): void {
    if (this.host.clientHeight === 0)
      return;
    if (this.kept?.isConnected === true) {
      const wanted = this.host.scrollTop + this.topOf(this.kept) - this.top;
      const room = Object.isNull(this.pointed) ? 0 : this.roomFor(wanted);
      this.setRoom(room);
      this.host.scrollTop = wanted;
      if (room > 0)
        this.heldScroll = this.host.scrollTop;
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
    if (room === 0)
      this.heldScroll = null;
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
