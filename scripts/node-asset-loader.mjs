const ASSET_EXTENSIONS = /\\.(?:avif|gif|jpe?g|png|svg|webp)$/i;

export async function load(url, context, nextLoad) {
  if (ASSET_EXTENSIONS.test(new URL(url).pathname)) {
    return {
      format: 'module',
      shortCircuit: true,
      source: `export default ${JSON.stringify(url)};`,
    };
  }

  return nextLoad(url, context);
}
