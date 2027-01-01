/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { brotliCompressSync } from "node:zlib";

import type { LocalHttpServer } from "./local-http-server.fixture.js";
import { ZipArchive } from "./zip-archive.fixture.js";

export class GrokRegistry {
  public static readonly latest: string = "/@xai-official/grok/latest";
  public static readonly versions: string = "/@xai-official/grok";

  private readonly server: LocalHttpServer;
  private readonly target: string;

  public constructor(server: LocalHttpServer, platform: string) {
    this.server = server;
    this.target = `${platform}-x64`;
  }

  public get address(): string {
    return this.server.url("/");
  }

  public manifest(version: string): string {
    return `/@xai-official/grok-${this.target}/${version}`;
  }

  public tarball(version: string): string {
    return `/@xai-official/grok-${this.target}/-/grok-${this.target}-${version}.tgz`;
  }

  public publish(version: string, output: string = `grok ${version}`): Buffer {
    return this.publishProgram(version, brotliCompressSync(GrokRegistry.build(output)));
  }

  public publishProgram(version: string, program: Buffer, member: string = this.target.startsWith("win32") ? "package/bin/grok.exe.br" : "package/bin/grok.br"): Buffer {
    const archive = ZipArchive.stored([{ name: member, data: program }]);
    this.name(version);
    this.describe(version, { tarball: this.server.url(this.tarball(version)), integrity: GrokRegistry.integrity(archive) });
    this.server.serve(this.tarball(version), archive);
    return archive;
  }

  public name(version: string, fields: Readonly<Record<string, string>> = {}): void {
    this.server.serve(GrokRegistry.latest, Buffer.from(JSON.stringify({ name: "@xai-official/grok", version, ...fields })));
  }

  public describe(version: string, dist: unknown): void {
    this.server.serve(this.manifest(version), Buffer.from(JSON.stringify({ version, dist })));
  }

  public static integrity(archive: Buffer): string {
    return `sha512-${createHash("sha512").update(archive).digest("base64")}`;
  }

  private static build(output: string): Buffer {
    return Buffer.from(`console.log(${JSON.stringify(output)});\n`);
  }
}
