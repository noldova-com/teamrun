/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class RestyledElements {
  private static readonly animation: string = "nol-restyled";
  private readonly rule: CSSStyleSheet = new CSSStyleSheet();
  private readonly keyframes: CSSStyleSheet = new CSSStyleSheet();
  private readonly timeline: DocumentTimeline = new DocumentTimeline();
  private readonly animations: CSSAnimation[] = [];
  private turn: number = 1;
  private isRead: boolean = false;

  public constructor(within: string) {
    this.rule.replaceSync(`${within} * { animation: ${RestyledElements.animation} 1s paused !important }`);
    this.renew();
    document.adoptedStyleSheets.push(this.rule, this.keyframes);
  }

  public watch(): void {
    for (const animation of document.getAnimations())
      if (animation instanceof CSSAnimation && animation.animationName === RestyledElements.animation && animation.timeline !== this.timeline)
        this.animations.push(animation);
    for (const animation of this.animations)
      animation.timeline = this.timeline;
    if (this.animations.length === 0)
      throw new Error("There are no elements to watch.");
    this.renew();
    this.renew();
  }

  public found(): readonly Element[] {
    if (this.isRead)
      throw new Error("The restyled elements were read already, and reading them makes the browser restyle more of them later.");
    this.isRead = true;
    const elements: Element[] = [];
    for (const { effect } of this.animations)
      if (effect instanceof KeyframeEffect && !Object.isNull(effect.target) && effect.getKeyframes().some(t => t["orphans"] === String(this.turn)))
        elements.push(effect.target);
    return elements;
  }

  public release(): void {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(t => t !== this.rule && t !== this.keyframes);
  }

  private renew(): void {
    document.body.getBoundingClientRect();
    this.turn++;
    this.keyframes.replaceSync(`@keyframes ${RestyledElements.animation} { to { orphans: ${this.turn} } }`);
    document.body.getBoundingClientRect();
  }
}
