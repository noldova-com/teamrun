/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChainDeadline {
  private readonly deadline: number;
  private readonly stopDeadline: number;

  public constructor(deadline: number, stopDeadline: number) {
    this.deadline = deadline;
    this.stopDeadline = stopDeadline;
  }

  public async endedAsync(ended: Promise<void>, describe: () => Promise<string>, stop: () => Promise<void>): Promise<void> {
    if (await ChainDeadline.withinAsync(ended, this.deadline))
      return;
    const lines = [`No work ended within ${this.deadline} ms.`];
    try {
      lines.push(await describe());
    }
    catch (error) {
      lines.push(`The description failed: ${String(error)}`);
    }
    const stopping = stop().catch((error: unknown) => {
      lines.push(`The part's deactivation failed: ${String(error)}`);
    });
    if (!await ChainDeadline.withinAsync(stopping, this.stopDeadline))
      lines.push(`The part's deactivation didn't end within ${this.stopDeadline} ms.`);
    throw new Error(lines.join("\n"));
  }

  private static async withinAsync(work: Promise<unknown>, deadline: number): Promise<boolean> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), deadline);
    });
    try {
      return await Promise.race([work.then(() => true), late]);
    }
    finally {
      clearTimeout(timer);
    }
  }
}
