/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class MessageMark {
  public readonly name: string;
  public readonly place: string;

  public constructor(name: string, place: string) {
    this.name = name;
    this.place = place;
  }

  public saidOf(element: HTMLElement): readonly string[] {
    const stands = element.matches(`:has(${this.place})`);
    return element.classList.contains(this.name) === stands ? stands ? [this.name] : [] : [`${this.name} is ${stands ? "missing" : "wrong"}`];
  }
}
