const ASSET_EXTENSIONS = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

export async function load(url, context, nextLoad) {
  const pathname = new URL(url).pathname;
  if (ASSET_EXTENSIONS.test(pathname)) {
    return {
      format: 'module',
      shortCircuit: true,
      source: 'export default ' + JSON.stringify(url) + ';',
    };
  }

  return nextLoad(url, context);
}
