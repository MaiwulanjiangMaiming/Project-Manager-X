const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const isWatch = process.argv.includes('--watch');
const isDev = process.argv.includes('--dev');

const buildOptions = [
  {
    entryPoints: ['./src/extension.ts'],
    bundle: true,
    outfile: './dist/extension.js',
    platform: 'node',
    target: 'node16',
    format: 'cjs',
    external: ['vscode'],
    minify: !isDev,
    sourcemap: isDev,
    treeShaking: true,
    drop: isDev ? [] : ['console', 'debugger'],
    metafile: true
  },
  {
    entryPoints: ['./src/webview/index.tsx'],
    bundle: true,
    outfile: './dist/webview.js',
    platform: 'browser',
    target: 'es2020',
    format: 'iife',
    minify: !isDev,
    sourcemap: isDev,
    treeShaking: true,
    drop: isDev ? [] : ['console', 'debugger'],
    define: {
      'process.env.NODE_ENV': '"production"'
    }
  }
];

async function build() {
  try {
    for (const options of buildOptions) {
      if (isWatch) {
        const ctx = await esbuild.context(options);
        await ctx.watch();
      } else {
        const result = await esbuild.build(options);
        if (result.metafile && options.outfile.includes('extension')) {
          fs.writeFileSync('./dist/extension.meta.json', JSON.stringify(result.metafile, null, 2));
        }
      }
    }

    // CSS is kept as a separate file and loaded via a nonce-bearing <link>.
    // This lets extension.ts use a strict style-src CSP instead of 'unsafe-inline'.
    const cssPath = './src/webview/styles/global.css';
    if (fs.existsSync(cssPath)) {
      fs.copyFileSync(cssPath, './dist/webview.css');
    }

    console.log('Build complete');
  } catch (err) {
    console.error('Build failed:', err);
    process.exit(1);
  }
}

build();
