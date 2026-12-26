/**
 * Matsynth's 120 bark, rock, ground and masonry surfaces, grown by matsynth.wasm. Runs in Node (grow.mjs) and in the
 * browser. Pass the bytes of matsynth.wasm. Matsynth is MPL-2.0: LICENSE is beside this file, source/ rebuilds the wasm.
 */
export async function loadMatsynth(wasm) {
  const { instance: { exports: x } } = await WebAssembly.instantiate(wasm);
  const read = (length) => new Uint8Array(x.memory.buffer, x.output(), length).slice();
  return {
    list: () => new TextDecoder().decode(read(x.list())).trim().split('\n').map((line) => {
      const [name, engine, meters] = line.split(' ');
      return { name, engine, meters: Number(meters) };
    }),
    /** `seed` 0 keeps the preset's own seed; any other whole number is a new variation. */
    grow(name, size = 512, seed = 0) {
      if (!Number.isInteger(size) || size < 64 || size > 2048) throw new Error('size: a whole number from 64 to 2048');
      if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('seed: a whole number from 0');
      const id = new TextEncoder().encode(name);
      const at = x.input(id.length);
      new Uint8Array(x.memory.buffer, at, id.length).set(id);
      const length = x.grow(size, seed);
      if (!length) throw new Error(`unknown preset "${name}"; run: node grow.mjs list`);
      const all = read(length), n = size * size;
      return { size, color: all.subarray(0, 3 * n), normal: all.subarray(3 * n, 6 * n), orm: all.subarray(6 * n, 9 * n), height: all.subarray(9 * n) };
    },
  };
}
