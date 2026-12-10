/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SharedMcpChallenge {
  public readonly resourceMetadataUrl: string | null;
  public readonly scope: string | null;

  public constructor(resourceMetadataUrl: string | null, scope: string | null) {
    this.resourceMetadataUrl = resourceMetadataUrl;
    this.scope = scope;
  }
}
