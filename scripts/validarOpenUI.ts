import { _electron } from 'playwright';
import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { normalizarRespostaOpenUI } from '../shared/normalizarOpenUI';
import { erroInterfaceOpenUI } from '../shared/openui';

await mkdir('artifacts/openui', { recursive: true });
await build({
    entryPoints: ['scripts/fixtures/galeriaOpenUI.tsx'], bundle: true, format: 'iife', platform: 'browser',
    outfile: 'artifacts/openui/galeria.js', define: { 'process.env.NODE_ENV': '"production"' },
});
const htmlCompilado = await readFile('dist/index.html', 'utf8');
const css = htmlCompilado.match(/href="([^\"]+\.css)"/)?.[1];
assert.ok(css);
const caminhoCss = resolve('dist', css.replace(/^\//, '')).replaceAll('\\', '/');
const politica = htmlCompilado.match(/content="(default-src[^\"]+)"/)?.[1];
const gerados: Record<string, string> = {};
if (process.env.SELENE_TESTE_GERADOS) {
    for (const nome of process.env.SELENE_TESTE_GERADOS === 'todos' ? ['hoteis', 'dashboard', 'viagem'] : ['viagem']) {
        const arquivo = process.env.SELENE_TESTE_GERADOS === 'todos'
            ? `artifacts/openui/geracao-${nome}-0.txt` : process.env.SELENE_TESTE_GERADOS;
        const resposta = normalizarRespostaOpenUI(await readFile(arquivo, 'utf8'));
        assert.equal(erroInterfaceOpenUI(resposta), null);
        const codigo = resposta.match(/```openui\s*([\s\S]*?)```/)?.[1];
        assert.ok(codigo);
        gerados[nome] = codigo;
    }
}
await writeFile('artifacts/openui/exemplos.js', 'window.exemplosOpenUI=' + JSON.stringify(gerados) + ';');
await writeFile('artifacts/openui/index.html', `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${politica}">
<link rel="stylesheet" href="file:///${caminhoCss}"></head><body class="bg-fundo text-principal">
<div id="root"></div><script src="exemplos.js"></script><script src="galeria.js"></script></body></html>`);
await writeFile('artifacts/openui/principal.cjs', `const {app,BrowserWindow}=require('electron');
app.whenReady().then(()=>{const w=new BrowserWindow({width:1120,height:1100,show:false,title:'Validação OpenUI',
webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
w.loadFile(__dirname+'/index.html');w.once('ready-to-show',()=>w.showInactive());});`);
const ambiente = Object.fromEntries(Object.entries(process.env)
    .filter((entrada): entrada is [string, string] => entrada[1] !== undefined));
delete ambiente.ELECTRON_RUN_AS_NODE;
const aplicativo = await _electron.launch({ executablePath: resolve('node_modules/electron/dist/electron.exe'),
    args: [resolve('artifacts/openui/principal.cjs')], env: ambiente });
try {
    const pagina = await aplicativo.firstWindow({ timeout: 20000 });
    pagina.setDefaultTimeout(15000);
    const erros: string[] = [];
    pagina.on('pageerror', (erro) => { erros.push(erro.message); console.error(erro.message); });
    for (const nome of ['hoteis', 'dashboard', 'viagem']) {
        await pagina.getByRole('button', { name: nome, exact: true }).click();
        await pagina.locator('[data-ui="openui"]').waitFor();
        await pagina.waitForTimeout(1200);
        assert.equal(await pagina.getByRole('alert').count(), 0);
        await pagina.screenshot({ path: `artifacts/openui/${nome}.png`, fullPage: true });
    }
    if (!process.env.SELENE_TESTE_GERADOS) {
        await pagina.getByRole('textbox').first().fill('Lisboa');
        await pagina.getByText('Hotel boutique', { exact: true }).click();
        await pagina.getByRole('button', { name: 'Planejar minha viagem', exact: true }).click();
        await pagina.waitForFunction(() => document.querySelector('output')?.textContent?.includes('Lisboa'));
        assert.match(await pagina.locator('output').innerText(), /hotel/);
    }
    if (process.env.SELENE_TESTE_FORMULARIO_REAL) {
        await pagina.getByRole('textbox').first().fill('Lisboa');
        await pagina.getByRole('combobox').first().click();
        await pagina.getByRole('option', { name: 'Cultural', exact: true }).click();
        await pagina.getByText(/(?:Select|Choose|Pick).*(?:date|range)/i).first().click();
        await pagina.getByRole('button', { name: /November 20/ }).first().click();
        await pagina.getByRole('button', { name: /November 24/ }).first().click();
        await pagina.getByRole('button', { name: 'Próximo passo', exact: true }).click();
        await pagina.screenshot({ path: 'artifacts/openui/formulario-envio-debug.png', fullPage: true });
        await pagina.waitForFunction(() => document.querySelector('output')?.textContent?.includes('Lisboa'));
        const envio = await pagina.locator('output').innerText();
        assert.match(envio, /cultural/);
        await writeFile('artifacts/openui/envio-formulario-qwen.txt', envio);
    }
    await pagina.setViewportSize({ width: 460, height: 950 });
    await pagina.screenshot({ path: 'artifacts/openui/viagem-compacta.png', fullPage: true });
    assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await pagina.setViewportSize({ width: 1000, height: 900 });
    await pagina.getByRole('button', { name: 'Avançar streaming' }).click();
    await pagina.getByText('Hotéis modernos', { exact: true }).waitFor();
    assert.equal(await pagina.locator('pre').filter({ hasText: 'root = Stack' }).count(), 0);
    await pagina.getByRole('button', { name: 'Avançar streaming' }).click();
    await pagina.getByText('Detalhes da seleção', { exact: true }).waitFor();
    await pagina.screenshot({ path: 'artifacts/openui/streaming.png', fullPage: true });
    assert.deepEqual(erros, []);
    console.log(process.env.SELENE_TESTE_GERADOS
        ? 'Saídas reais normalizadas e renderização compacta validadas.'
        : 'Cards, gráficos, formulário, envio dos valores e largura compacta validados.');
} finally {
    await aplicativo.close();
}
