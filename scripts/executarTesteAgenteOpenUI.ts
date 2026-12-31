import { build } from 'esbuild';
import { execFileSync, spawn } from 'node:child_process';

await build({ entryPoints: ['scripts/validarAgenteOpenUI.ts'], bundle: true, platform: 'node', format: 'cjs',
    external: ['electron'], outfile: 'artifacts/validarAgenteOpenUI.cjs' });
const ambiente = { ...process.env };
delete ambiente.ELECTRON_RUN_AS_NODE;
ambiente.SELENE_TESTE_PROCESSO ??= execFileSync('powershell.exe', ['-NoProfile', '-Command',
    '(Get-CimInstance Win32_Process -Filter "name=\'llama-server.exe\'").CommandLine'],
{ encoding: 'utf8', windowsHide: true }).trim();
if (process.argv[2]) ambiente.SELENE_TESTE_CATEGORIA = process.argv[2];
if (process.argv[3]) ambiente.SELENE_TESTE_RESULTADOS = process.argv[3];
const processo = spawn('node_modules/electron/dist/electron.exe', ['artifacts/validarAgenteOpenUI.cjs'], {
    env: ambiente, stdio: 'inherit', windowsHide: true,
});
processo.once('error', (erro) => { throw erro; });
processo.once('exit', (codigo) => { process.exitCode = codigo ?? 1; });
