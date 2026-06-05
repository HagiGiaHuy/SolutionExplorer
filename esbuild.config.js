const esbuild = require('esbuild');

const watch = process.argv.includes('--watch');

const ctxOpts = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'dist/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  sourcemap: true,
  minify: !watch,
  logLevel: 'info'
};

(async () => {
  if (watch) {
    const ctx = await esbuild.context(ctxOpts);
    await ctx.watch();
    console.log('[esbuild] watching...');
  } else {
    await esbuild.build(ctxOpts);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
