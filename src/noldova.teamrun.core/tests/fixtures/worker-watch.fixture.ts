/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Worker } from "node:worker_threads";

export class WorkerWatch implements Disposable {
  private readonly watch: (worker: Worker) => void;
  public count: number = 0;

  public constructor(onFirst: (worker: Worker) => void = () => undefined) {
    this.watch = worker => {
      this.count += 1;
      if (this.count === 1)
        onFirst(worker);
    };
    process.on("worker", this.watch);
  }

  public [Symbol.dispose](): void {
    process.off("worker", this.watch);
  }
}
