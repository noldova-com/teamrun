/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FlowPoint } from "./flow-point";

export class FlowSegment {
  public readonly start: FlowPoint;
  public readonly length: number;
  public readonly angle: number;
  public readonly before: number;
  public readonly key: string;

  public constructor(start: FlowPoint, length: number, angle: number, before: number, key: string) {
    this.start = start;
    this.length = length;
    this.angle = angle;
    this.before = before;
    this.key = key;
  }

  public static along(points: readonly FlowPoint[]): readonly FlowSegment[] {
    const segments: FlowSegment[] = [];
    let before = 0;
    points.reduce((start, end, index) => {
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      segments.push(new FlowSegment(start, length, Math.atan2(end.y - start.y, end.x - start.x), before, `${index}/${points.length}`));
      before += length;
      return end;
    });
    return segments;
  }
}
