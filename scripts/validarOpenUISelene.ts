import { _electron } from 'playwright';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { esquemaDados } from '../shared/contratos';
import { normalizarRespostaOpenUI } from '../shared/normalizarOpenUI';

await mkdir('.teste-dados', { recursive: true });
const pasta = await mkdtemp(resolve('.teste-dados', 'openui-'));
const arquivos = process.env.SELENE_TESTE_CONVERSAS
    ? JSON.parse(process.env.SELENE_TESTE_CONVERSAS) as { nome: string; arquivo: string }[]
    : ['hoteis', 'dashboard', 'viagem'].map((nome) => ({ nome, arquivo: '' }));
const conversas = await Promise.all(arquivos.map(async ({ nome, arquivo }) => arquivo
    ? { ...JSON.parse(await readFile(arquivo, 'utf8')), titulo: 'OpenUI ' + nome }
    : { id: randomUUID(), titulo: 'OpenUI ' + nome, modo: 'chat', atualizadoEm: new Date().toISOString(),
        mensagens: [{ id: randomUUID(), papel: 'assistant', estado: 'concluida', criadoEm: new Date().toISOString(),
            texto: normalizarRespostaOpenUI(await readFile(`artifacts/openui/geracao-${nome}-0.txt`, 'utf8')) }] }));
await writeFile(resolve(pasta, 'selene.json'), JSON.stringify(esquemaDados.parse({
    versao: 1, configuracao: {}, modelos: [], conversas,
})));
const ambiente = Object.fromEntries(Object.entries({ ...process.env, SELENE_TESTE: '1', SELENE_TESTE_DADOS: pasta })
    .filter((entrada): entrada is [string, string] => entrada[1] !== undefined));
delete ambiente.ELECTRON_RUN_AS_NODE;
const aplicativo = await _electron.launch({ executablePath: resolve('node_modules/electron/dist/electron.exe'),
    args: ['.'], env: ambiente });
try {
    const pagina = await aplicativo.firstWindow();
    pagina.setDefaultTimeout(20000);
    await pagina.setViewportSize({ width: 1460, height: 1100 });
    const erros: string[] = [];
    pagina.on('pageerror', (erro) => erros.push(erro.message));
    for (const { nome } of arquivos) {
        await pagina.getByText('OpenUI ' + nome, { exact: true }).first().click();
        await pagina.locator('[data-ui="openui"]').waitFor();
        await pagina.waitForTimeout(1500);
        assert.equal(await pagina.getByRole('alert').count(), 0);
        if (nome === 'hoteis' && process.env.SELENE_TESTE_CONVERSAS) {
            const fotos = await pagina.locator('.openui-visual-first-card').evaluateAll((elementos) =>
                elementos.map((elemento) => elemento instanceof HTMLImageElement ? elemento.src
                    : getComputedStyle(elemento).getPropertyValue('--openui-visual-card-image')
                        .trim().match(/^url\(["']?(.+?)["']?\)$/)?.[1]).filter(Boolean));
            assert(fotos.length >= 2, 'A seleção deve apresentar fotos reais.');
            const carregadas = await pagina.evaluate(async (urls) => Promise.all(urls.map((url) =>
                new Promise<boolean>((resolver) => {
                    const imagem = new Image();
                    const tempo = setTimeout(() => resolver(false), 10000);
                    imagem.onload = () => { clearTimeout(tempo); resolver(true); };
                    imagem.onerror = () => { clearTimeout(tempo); resolver(false); };
                    imagem.src = url!;
                }))), fotos);
            assert(carregadas.filter(Boolean).length >= 2, 'Ao menos duas fotos devem carregar de fato.');
        }
        await pagina.locator('[data-ui="lista-mensagens"]').evaluate((elemento) => {
            for (let atual = elemento.parentElement; atual; atual = atual.parentElement) atual.scrollTop = 0;
        });
        await pagina.waitForTimeout(100);
        await pagina.screenshot({ path: `artifacts/openui/selene-${nome}.png` });
    }
    assert.deepEqual(erros, []);
    console.log('Saídas reais renderizadas no Chat da Selene com histórico isolado.');
} finally {
    await aplicativo.close();
}
