import { build, type BuildOptions } from 'esbuild';

const comum: BuildOptions = {
    outdir: 'dist-electron',
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['electron', 'electron-updater', 'node-pty'],
    sourcemap: true,
    target: 'node22',
};

await Promise.all([
    build({
        ...comum,
        entryPoints: ['electron/principal.ts'],
    }),
    build({ ...comum, entryPoints: ['electron/preload.ts'] }),
]);
