/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ProjectImage {
  public readonly target: string;
  public readonly mediaType: string;
  public readonly bytes: Buffer;

  public constructor(target: string, mediaType: string, bytes: Buffer) {
    this.target = target;
    this.mediaType = mediaType;
    this.bytes = bytes;
  }
}
