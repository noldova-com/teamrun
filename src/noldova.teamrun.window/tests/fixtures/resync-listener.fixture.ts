/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ResyncListener {
  public heard: number = 0;

  public readonly hear: () => void = () => {
    this.heard++;
  };
}
