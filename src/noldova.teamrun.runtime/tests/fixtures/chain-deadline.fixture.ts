/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ChainDeadline {
  public static async endedAsync(ended: Promise<void>, deadline: number, describe: () => Promise<string>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), deadline);
    });
    try {
      if (await Promise.race([ended.then(() => true), late]))
        return;
    }
    finally {
      clearTimeout(timer);
    }
    throw new Error(`The hand-off chain didn't end within ${deadline} ms.\n${await describe()}`);
  }
}
