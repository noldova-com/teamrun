/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

export class StepsMember {
  public static readonly places: readonly string[] = ["to the person", "started by a command", "under another chat's line", "under its own command's line", "to another chat",
    "after a message that waits"];
  public static readonly outcomes: readonly StepsMember[] = [
    new StepsMember("failed with its reason", MessageStatus.Failed, { hasError: true }), new StepsMember("failed", MessageStatus.Failed),
    new StepsMember("cancelled", MessageStatus.Cancelled), new StepsMember("interrupted", MessageStatus.Interrupted),
    new StepsMember("from another teammate", MessageStatus.Completed, { isOther: true }), new StepsMember("twenty minutes late", MessageStatus.Completed, { isLate: true })
  ];
  public static readonly ended: readonly StepsMember[] = StepsMember.places.flatMap(place => [
    new StepsMember("with steps", MessageStatus.Completed), new StepsMember("with text only", MessageStatus.Completed, { hasSteps: false }), ...StepsMember.outcomes
  ].map(t => t.at(place)));
  public static readonly checked: readonly StepsMember[] = StepsMember.places.map(place =>
    new StepsMember("with steps, then a check with nothing to say runs", MessageStatus.Completed, { hasCheck: true }).at(place));
  public static readonly running: readonly StepsMember[] = StepsMember.places.flatMap(place => [
    new StepsMember("running", MessageStatus.Running), new StepsMember("running with steps only", MessageStatus.Running, { hasText: false }),
    new StepsMember("running with text only", MessageStatus.Running, { hasSteps: false }),
    new StepsMember("running, from another teammate", MessageStatus.Running, { isOther: true }), new StepsMember("running, twenty minutes late", MessageStatus.Running, { isLate: true })
  ].map(t => t.at(place)));

  public static readonly asking: readonly StepsMember[] = StepsMember.places.map(place =>
    new StepsMember("waiting for permission", MessageStatus.AwaitingApproval).at(place));

  public static readonly all: readonly StepsMember[] = [...StepsMember.ended, ...StepsMember.checked, ...StepsMember.running, ...StepsMember.asking];
  public static readonly basic: readonly StepsMember[] = StepsMember.ended.filter(t => t.status === MessageStatus.Completed && t.hasSteps && !t.isOther && !t.isLate);

  public readonly hasSteps: boolean;
  public readonly hasText: boolean;
  public readonly hasError: boolean;
  public readonly isOther: boolean;
  public readonly isLate: boolean;
  public readonly hasCheck: boolean;

  public constructor(private readonly kind: string, public readonly status: MessageStatus, private readonly traits: {
    readonly hasSteps?: boolean; readonly hasText?: boolean; readonly hasError?: boolean; readonly isOther?: boolean; readonly isLate?: boolean;
    readonly hasCheck?: boolean;
  } = {}, private readonly place: string = "to the person") {
    this.hasSteps = traits.hasSteps ?? true;
    this.hasText = traits.hasText ?? true;
    this.hasError = traits.hasError ?? false;
    this.isOther = traits.isOther ?? false;
    this.isLate = traits.isLate ?? false;
    this.hasCheck = traits.hasCheck ?? false;
  }

  public get name(): string {
    return `${this.place} ${this.kind}`;
  }

  public get isRunning(): boolean {
    return this.status === MessageStatus.Running;
  }

  public get isAsking(): boolean {
    return this.status === MessageStatus.AwaitingApproval;
  }

  public get isLive(): boolean {
    return this.isRunning || this.isAsking;
  }

  public get isWake(): boolean {
    return this.place === StepsMember.places[1];
  }

  public get isUnderChat(): boolean {
    return this.place === StepsMember.places[2] || this.answersChat;
  }

  public get answersChat(): boolean {
    return this.place === StepsMember.places[4];
  }

  public get isUnderCommand(): boolean {
    return this.place === StepsMember.places[3];
  }

  public get isAfterWaiting(): boolean {
    return this.place === StepsMember.places[5];
  }

  public get staysInLine(): boolean {
    return this.isRunning && (this.isWake || this.answersChat);
  }

  public at(place: string): StepsMember {
    return new StepsMember(this.kind, this.status, this.traits, place);
  }

  public keepsName(before: StepsMember | undefined): boolean {
    return Object.isUndefined(before) || this.isLate || this.isOther !== before.isOther || !this.isLive && this.status !== MessageStatus.Completed;
  }
}
