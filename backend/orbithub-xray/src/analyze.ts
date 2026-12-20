import createModule from "../wasm/xray.js";

type XrayModule = {
  _analyze(ptr: number): number;
  _malloc(size: number): number;
  _free(ptr: number): void;
  UTF8ToString(ptr: number): string;
  stringToUTF8(str: string, ptr: number, maxBytes: number): void;
  lengthBytesUTF8(str: string): number;
};

// Load the WebAssembly module once and reuse it for every request.
let modulePromise: Promise<XrayModule> | null = null;
function load(): Promise<XrayModule> {
  if (!modulePromise) modulePromise = createModule() as Promise<XrayModule>;
  return modulePromise;
}

// JSON text in, JSON text out (runs the C++ engine).
export async function analyze(jsonIn: string): Promise<string> {
  const m = await load();
  const size = m.lengthBytesUTF8(jsonIn) + 1;
  const inPtr = m._malloc(size);           // copy the input into WebAssembly memory
  try {
    m.stringToUTF8(jsonIn, inPtr, size);
    const outPtr = m._analyze(inPtr);      // C++ keeps the output string alive itself
    return m.UTF8ToString(outPtr);
  } finally {
    m._free(inPtr);
  }
}
