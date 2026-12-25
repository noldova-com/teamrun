/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class RequestTimes {
  public readonly name: string;
  public readonly asked: number;
  public readonly started: number;
  public readonly ended: number;

  public constructor(name: string, asked: number, started: number, ended: number) {
    this.name = name;
    this.asked = asked;
    this.started = started;
    this.ended = ended;
  }
}
