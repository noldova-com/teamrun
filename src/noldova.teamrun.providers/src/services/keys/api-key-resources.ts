/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ApiKeyResources {
  public static readonly keyPath: string = "/";
  public static readonly loopbackAddress: string = "127.0.0.1";
  public static readonly authorizationHeader: string = "Authorization";
  public static readonly utf8Encoding: BufferEncoding = "utf8";
  public static readonly errorEvent: string = "error";
  public static readonly okStatus: number = 200;
  public static readonly failedExit: number = 1;

  public static formatBearerValue(token: string): string {
    return `Bearer ${token}`;
  }
}
