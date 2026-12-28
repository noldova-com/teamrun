/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";
import { MessageChannel, type Worker } from "node:worker_threads";

import { type IMessagePreparer, Resources } from "@noldova/teamrun.core";

import { WorkerWatch } from "./worker-watch.fixture.js";

export class HeldPreparation implements Disposable {
  private static readonly module: string = "import { parentPort, workerData } from 'node:worker_threads'; "
    + "const { gate, port } = await new Promise(resolve => parentPort.once('message', resolve)); "
    + "export class StoredValues { prepare() { "
    + "gate[1] = Atomics.load(workerData.state, 0); Atomics.store(gate, 2, 1); port.postMessage(0); port.close(); Atomics.wait(gate, 0, 0); "
    + "return { json: '{}', storedLength: null, contents: [] }; } }";
  private readonly gate: Int32Array<SharedArrayBuffer> = new Int32Array(new SharedArrayBuffer(3 * Int32Array.BYTES_PER_ELEMENT));
  private readonly channel: MessageChannel = new MessageChannel();
  private readonly started: PromiseWithResolvers<Worker> = Promise.withResolvers<Worker>();
  private readonly exited: PromiseWithResolvers<number> = Promise.withResolvers<number>();
  private readonly watch: WorkerWatch;
  public ends: number = 0;

  public constructor() {
    this.watch = new WorkerWatch(worker => {
      worker.terminate = async () => ++this.ends;
      worker.once("exit", this.exited.resolve);
      this.started.resolve(worker);
    });
  }

  public get isEntered(): boolean {
    return Atomics.load(this.gate, 2) > 0;
  }

  public get stateAtEntry(): number | undefined {
    return this.gate[1];
  }

  public async startAsync(preparer: IMessagePreparer, signal: AbortSignal): Promise<{ readonly outcome: Promise<string> }> {
    const module = Resources.storedValuesModule;
    Reflect.set(Resources, "storedValuesModule", `data:text/javascript,${encodeURIComponent(HeldPreparation.module)}`);
    const prepared = preparer.prepareAsync("{}", signal);
    Reflect.set(Resources, "storedValuesModule", module);
    const outcome = prepared.then(t => t.json, (error: Error) => error.name);
    await Promise.race([this.started.promise, prepared]);
    return { outcome };
  }

  public async loadAsync(): Promise<void> {
    const { port2: port } = this.channel;
    (await this.started.promise).postMessage({ gate: this.gate, port }, [port]);
  }

  public async whenEnteredAsync(): Promise<void> {
    const ended = this.exited.promise.then(code => {
      throw new Error(`The worker ended with ${code} before it began to prepare.`);
    });
    await Promise.race([once(this.channel.port1, "message"), ended]);
  }

  public async whenExitedAsync(): Promise<number> {
    return await this.exited.promise;
  }

  public release(): void {
    Atomics.store(this.gate, 0, 1);
    Atomics.notify(this.gate, 0);
  }

  public [Symbol.dispose](): void {
    this.watch[Symbol.dispose]();
    this.release();
    this.channel.port1.close();
    void this.started.promise.then(t => t.unref());
  }
}
