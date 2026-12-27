import { commands } from "vitest/browser";

declare module "vitest/browser" {
  interface BrowserCommands {
    probeStart: (trace: boolean) => Promise<void>;
    probeEnd: (name: string, frames: number, inTest: number) => Promise<void>;
  }
}

const most = 8;
const traced = [1, 6];
let index = -1;
const seen = new Set<number>();
const request = window.requestAnimationFrame.bind(window);
window.requestAnimationFrame = (callback: FrameRequestCallback): number => request(now => {
  seen.add(now);
  callback(now);
});

beforeEach(async context => {
  index++;
  if (index >= most) {
    context.skip();
    return;
  }
  await commands.probeStart(traced.includes(index));
  seen.clear();
  const started = performance.now();
  return async () => {
    await commands.probeEnd(context.task.name, seen.size, performance.now() - started);
  };
});
