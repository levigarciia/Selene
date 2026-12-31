import { BrainIcon, GearSixIcon, GlobeIcon, RobotIcon, StackIcon, type Icon } from '@phosphor-icons/react';

export type SecaoConfiguracoes = 'geral' | 'modelos' | 'motor' | 'memoria' | 'web';

export const secoesConfiguracoes: ReadonlyArray<{ id: SecaoConfiguracoes; nome: string; Icone: Icon }> = [
    { id: 'geral', nome: 'Geral', Icone: GearSixIcon },
    { id: 'modelos', nome: 'Modelos', Icone: StackIcon },
    { id: 'motor', nome: 'Motor local', Icone: RobotIcon },
    { id: 'memoria', nome: 'Memória', Icone: BrainIcon },
    { id: 'web', nome: 'Acesso web', Icone: GlobeIcon },
];

export const nomeSecao = (secao: SecaoConfiguracoes) => secoesConfiguracoes.find((item) => item.id === secao)!.nome;

export type ItemBusca = { id: string; titulo: string; secao: SecaoConfiguracoes; termos?: string };

/** Itens pesquisáveis; `id` é o atributo id da linha correspondente. */
export const itensBusca: ItemBusca[] = [
    { id: 'config-versao', titulo: 'Versão e atualizações', secao: 'geral', termos: 'update sobre' },
    { id: 'config-modelos', titulo: 'Modelos locais', secao: 'modelos', termos: 'gguf importar instalados' },
    { id: 'config-motor', titulo: 'Motor', secao: 'motor', termos: 'selene llama carregar' },
    { id: 'config-hardware', titulo: 'Hardware', secao: 'motor', termos: 'gpu vram ram' },
    {
        id: 'config-processamento',
        titulo: 'Processamento',
        secao: 'motor',
        termos: 'rocm vulkan cpu contexto camadas',
    },
    { id: 'config-temperatura', titulo: 'Temperatura', secao: 'motor', termos: 'criatividade' },
    { id: 'config-instrucao', titulo: 'Instrução', secao: 'motor', termos: 'prompt sistema' },
    { id: 'config-memoria', titulo: 'Memória', secao: 'memoria', termos: 'lembrar aprender fatos' },
    { id: 'config-acesso', titulo: 'Acesso pelo celular', secao: 'web', termos: 'rede wifi' },
    { id: 'config-porta', titulo: 'Porta', secao: 'web' },
    { id: 'config-chave-web', titulo: 'Exigir chave de acesso', secao: 'web', termos: 'senha' },
];

const normalizar = (texto: string) =>
    texto
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();

export function buscarConfiguracoes(consulta: string): ItemBusca[] {
    const termos = normalizar(consulta).split(/\s+/).filter(Boolean);
    if (!termos.length) return [];
    return itensBusca.filter((item) => {
        const palavras = normalizar(`${item.titulo} ${nomeSecao(item.secao)} ${item.termos ?? ''}`).split(/\s+/);
        return termos.every((termo) => palavras.some((palavra) => palavra.startsWith(termo)));
    });
}
