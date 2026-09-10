import { Temporal } from "temporal-polyfill";

const globalObject = globalThis as typeof globalThis & {
  Temporal?: typeof Temporal;
};

if (globalObject.Temporal === undefined) {
  globalObject.Temporal = Temporal;
}

export { Temporal };
