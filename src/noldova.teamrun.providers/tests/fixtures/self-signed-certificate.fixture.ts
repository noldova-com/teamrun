/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { generateKeyPairSync, sign } from "node:crypto";

export class SelfSignedCertificate {
  private static readonly DAY: number = 86_400_000;
  private static readonly ECDSA_WITH_SHA256: Buffer = SelfSignedCertificate.der(0x30, Buffer.from("06082a8648ce3d040302", "hex"));

  public readonly key: string;
  public readonly certificate: string;

  public constructor() {
    const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const name = SelfSignedCertificate.sequence(SelfSignedCertificate.der(0x31, SelfSignedCertificate.sequence(Buffer.from("0603550403", "hex"),
      SelfSignedCertificate.der(0x0c, Buffer.from("localhost")))));
    const names = SelfSignedCertificate.sequence(Buffer.from("0603551d11", "hex"),
      SelfSignedCertificate.der(0x04, SelfSignedCertificate.sequence(SelfSignedCertificate.der(0x82, Buffer.from("localhost")))));
    const authority = SelfSignedCertificate.sequence(Buffer.from("0603551d13", "hex"), Buffer.from("0101ff", "hex"),
      SelfSignedCertificate.der(0x04, SelfSignedCertificate.sequence(Buffer.from("0101ff", "hex"))));
    const now = Date.now();
    const content = SelfSignedCertificate.sequence(Buffer.from("a003020102", "hex"), Buffer.from("020101", "hex"), SelfSignedCertificate.ECDSA_WITH_SHA256, name,
      SelfSignedCertificate.sequence(SelfSignedCertificate.time(now - SelfSignedCertificate.DAY), SelfSignedCertificate.time(now + SelfSignedCertificate.DAY)), name,
      publicKey.export({ type: "spki", format: "der" }), SelfSignedCertificate.der(0xa3, SelfSignedCertificate.sequence(names, authority)));
    const signature = SelfSignedCertificate.der(0x03, Buffer.from([0]), sign("sha256", content, privateKey));
    const encoded = SelfSignedCertificate.sequence(content, SelfSignedCertificate.ECDSA_WITH_SHA256, signature).toString("base64");
    this.key = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    this.certificate = `-----BEGIN CERTIFICATE-----\n${encoded}\n-----END CERTIFICATE-----\n`;
  }

  private static time(at: number): Buffer {
    return SelfSignedCertificate.der(0x17, Buffer.from(`${new Date(at).toISOString().replace(/[-:T]/g, "").slice(2, 14)}Z`));
  }

  private static sequence(...parts: readonly Buffer[]): Buffer {
    return SelfSignedCertificate.der(0x30, ...parts);
  }

  private static der(tag: number, ...parts: readonly Buffer[]): Buffer {
    const content = Buffer.concat(parts);
    const size = content.length;
    const length = size < 0x80 ? [size] : size < 0x100 ? [0x81, size] : [0x82, size >> 8, size & 0xff];
    return Buffer.concat([Buffer.from([tag, ...length]), content]);
  }
}
