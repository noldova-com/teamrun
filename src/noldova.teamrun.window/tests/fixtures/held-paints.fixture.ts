/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PaintPacerService } from "../../src/app/services/paint-pacer.service";

export class HeldPaints {
  public readonly held: (() => void)[] = [];
  public readonly stopped: number[] = [];

  public static of(pacer: PaintPacerService): HeldPaints {
    const paints = new HeldPaints();
    vi.spyOn(pacer, "afterPaint").mockImplementation((done: () => void) => {
      paints.held.push(done);

      return () => paints.stopped.push(paints.held.length);
    });

    return paints;
  }
}
