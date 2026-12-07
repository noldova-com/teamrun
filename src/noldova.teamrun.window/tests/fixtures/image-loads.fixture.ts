/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ImageViewerService } from "../../src/app/services/image-viewer.service";
import { ImageLoadWait } from "./image-load-wait.fixture";
import { Wait } from "./wait.fixture";

export class ImageLoads {
  private readonly loads: Promise<HTMLImageElement | null>[] = [];
  private readonly waits: ImageLoadWait[] = [];

  private constructor(viewer: ImageViewerService) {
    const read = viewer.loadAsync.bind(viewer);
    vi.spyOn(viewer, "loadAsync").mockImplementation(image => {
      const load = read(image);
      this.loads.push(load);
      for (const wait of this.waits.filter(t => t.count <= this.loads.length))
        wait.settle();

      return load;
    });
  }

  public static of(viewer: ImageViewerService): ImageLoads {
    return new ImageLoads(viewer);
  }

  public settledAsync(count: number, what: string): Promise<readonly (HTMLImageElement | null)[]> {
    const started = this.loads.length >= count ? Promise.resolve() : new Promise<void>(resolve => {
      this.waits.push(new ImageLoadWait(count, resolve));
    });

    return Wait.settled(started.then(() => Promise.all(this.loads.slice(0, count))), what);
  }
}
