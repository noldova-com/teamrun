/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class TextSizeCase {
  public readonly interfaceSize: number;
  public readonly messageSize: number;
  public readonly codeSize: number;

  private constructor(interfaceSize: number, messageSize: number, codeSize: number) {
    this.interfaceSize = interfaceSize;
    this.messageSize = messageSize;
    this.codeSize = codeSize;
  }

  public static get default(): TextSizeCase {
    return new TextSizeCase(13, 13, 12);
  }

  public withInterface(size: number): TextSizeCase {
    return new TextSizeCase(size, this.messageSize, this.codeSize);
  }

  public withMessage(size: number): TextSizeCase {
    return new TextSizeCase(this.interfaceSize, size, this.codeSize);
  }

  public withCode(size: number): TextSizeCase {
    return new TextSizeCase(this.interfaceSize, this.messageSize, size);
  }
}
