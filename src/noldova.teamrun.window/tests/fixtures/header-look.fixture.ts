/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class HeaderLook {
  public readonly gap: number;
  public readonly nameSize: string;
  public readonly nameColor: string;
  public readonly linkSize: string;
  public readonly linkColor: string;
  public readonly chevronColor: string;

  public constructor(gap: number, nameSize: string, nameColor: string, linkSize: string, linkColor: string, chevronColor: string) {
    this.gap = gap;
    this.nameSize = nameSize;
    this.nameColor = nameColor;
    this.linkSize = linkSize;
    this.linkColor = linkColor;
    this.chevronColor = chevronColor;
  }

  public static of(name: HTMLElement, link: HTMLElement, chevron: HTMLElement): HeaderLook {
    const named = getComputedStyle(name);
    const linked = getComputedStyle(link);
    const gap = Math.round(link.getBoundingClientRect().left - name.getBoundingClientRect().right);
    return new HeaderLook(gap, named.fontSize, named.color, linked.fontSize, linked.color, getComputedStyle(chevron).color);
  }

  public static muted(header: HeaderLook, gap: number): HeaderLook {
    return new HeaderLook(Math.round(gap), header.nameSize, header.chevronColor, header.linkSize, header.linkColor, header.chevronColor);
  }
}
