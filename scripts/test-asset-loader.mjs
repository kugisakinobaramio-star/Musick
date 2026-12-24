// Node's test runner does not understand Vite's imported static image assets.
export async function load(url, context, nextLoad) {
  if (/\.(?:png|jpe?g|webp|gif|svg)$/i.test(new URL(url).pathname)) {
    return { format: 'module', source: 'export default "";', shortCircuit: true };
  }
  return nextLoad(url, context);
}
