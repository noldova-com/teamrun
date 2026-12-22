/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StoredFiltersData {
  public readonly services: string;
  public readonly workFolder: string;
  public readonly text: string;

  public constructor(services: string, workFolder: string, text: string) {
    this.services = services;
    this.workFolder = workFolder;
    this.text = text;
  }
}
