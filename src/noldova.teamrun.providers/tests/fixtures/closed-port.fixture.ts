/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ClosedPort {
  public static readonly number: number = 2;
  public static readonly address: string = `http://127.0.0.1:${String(ClosedPort.number)}`;
}
