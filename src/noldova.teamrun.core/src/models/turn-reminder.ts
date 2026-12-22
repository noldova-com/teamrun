/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TurnReminder {
  public readonly id: string;
  public readonly schedule: string;
  public readonly repeats: boolean;
  public readonly prompt: string;
  public readonly isRestored: boolean;
  public readonly dueAt: number;
  public readonly lifetime: number | null;

  public constructor(id: string, schedule: string, repeats: boolean, prompt: string, isRestored: boolean, dueAt: number,
    lifetime: number | null = null) {
    this.id = id;
    this.schedule = schedule;
    this.repeats = repeats;
    this.prompt = prompt;
    this.isRestored = isRestored;
    this.dueAt = dueAt;
    this.lifetime = lifetime;
  }
}
