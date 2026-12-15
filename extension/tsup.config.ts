import { defineConfig } from 'tsup';

import { BANNER, notices } from './scripts/notices';
import { versionAssets } from './scripts/version-assets';

export default defineConfig((options) => {
  const nodeEnv = options.watch ? 'development' : 'production';
  return {
    entry: ['src/main.tsx'],
    // Modules, so that the composer and its editor library load only where a
    // value composes (a template), as their own chunk.
    format: ['esm'],
    splitting: true,
    outExtension: () => ({ js: '.js' }),
    // Everything in the bundle: the browser loads no package by name.
    noExternal: [/./],
    clean: true,
    // Read by notices(), which deletes it.
    metafile: true,
    minify: !options.watch,
    sourcemap: !!options.watch,
    env: { NODE_ENV: nodeEnv },
    // After the build has written its files: the page, then the notices.
    async onSuccess() {
      versionAssets('dist', 'src/index.html');
      console.log(`THIRD-PARTY-NOTICES.txt: ${notices('dist').length} packages`);
    },
    // The browser builds of the composer's editor library, its production
    // one when not watching: never the development build beside it.
    platform: 'browser',
    esbuildOptions(esbuild) {
      esbuild.conditions = [nodeEnv];
    },
    // Every built file points to the notices. CJS deps (react-dom) reference
    // `process` at runtime.
    banner: {
      js: `${BANNER}\nvar process = { env: { NODE_ENV: ${JSON.stringify(nodeEnv)} } };`,
      css: BANNER,
    },
  };
});
