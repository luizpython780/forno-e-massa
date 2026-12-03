
import {
    CATEGORIAS,
    TAMANHOS,
    buscarProduto,
    listarBordasPermitidas,
    listarAdicionaisPermitidos
} from "./catalogo.js";

import { focarSemRolar, formatarMoeda } from "./utils.js";

const TAMANHO_PADRAO = "M";
const BORDA_PADRAO = "tradicional";
const LIMITE_OBSERVACOES = 250;
const QUANTIDADE_MINIMA = 1;
const QUANTIDADE_MAXIMA = 99;

let elementos = null;
let produtoAtual = null;
let tamanhoAtual = null;
let bordaAtual = null;
let quantidadeAtual = QUANTIDADE_MINIMA;

const adicionaisSelecionados = new Set();

let elementoOrigem = null;
let pressionouFundo = false;
let posicaoAnterior = { x: 0, y: 0 };

function obterElementos() {
    const dialogo = document.getElementById("customization-dialog");

    if (!dialogo) {
        return null;
    }

    const obter = id => document.getElementById(`customization-${id}`);

    return {
        dialogo,
        formulario: obter("form"),
        fechar: obter("close"),
        cancelar: obter("cancel"),
        conteudo: obter("content"),

        imagem: obter("image-host"),
        categoria: obter("category"),
        nome: obter("product-name"),
        descricao: obter("description"),

        tamanho: obter("size-section"),
        opcoesTamanho: obter("size-options"),

        borda: obter("border-section"),
        opcoesBorda: obter("border-options"),

        adicionais: obter("extras-section"),
        opcoesAdicionais: obter("extra-options"),

        observacoes: obter("notes"),
        contadorObservacoes: obter("notes-count"),

        quantidade: obter("quantity"),
        diminuir: obter("decrease"),
        aumentar: obter("increase"),

        adicionar: obter("add"),
        erro: obter("error"),

        precoUnitario: obter("unit-price"),
        precoTotal: obter("total"),

        resumoPrecos: dialogo.querySelector(
            ".customization-price-summary"
        )
    };
}

function estruturaValida(referencias) {
    return Boolean(
        referencias &&
        Object.values(referencias).every(elemento => elemento !== null) &&
        typeof referencias.dialogo.showModal === "function" &&
        typeof referencias.dialogo.close === "function"
    );
}

export function personalizacaoEstaAberta() {
    return Boolean(elementos?.dialogo.open);
}

function localizarBotaoProduto(produtoId) {
    const cards = document.querySelectorAll("#product-grid .pizza-card");

    for (const card of cards) {
        if (card.dataset.productId === produtoId) {
            return card.querySelector(".add-button");
        }
    }

    return null;
}

function obterNomeCategoria(categoriaId) {
    const categoria = CATEGORIAS.find(
        item => item.id === categoriaId
    );

    return categoria?.nome || "Pizza artesanal";
}

function carregarImagem(produto) {
    const recipiente = elementos.imagem;
    recipiente.replaceChildren();

    if (!produto.imagem) {
        recipiente.textContent = "Foto em breve";
        return;
    }

    const imagem = document.createElement("img");

    imagem.alt = `Foto ilustrativa de ${produto.nome}`;
    imagem.width = 800;
    imagem.height = 600;
    imagem.decoding = "async";

    imagem.addEventListener("error", () => {
        if (imagem.parentElement === recipiente) {
            recipiente.textContent = "Foto indisponível";
        }
    }, { once: true });

    recipiente.appendChild(imagem);
    imagem.src = produto.imagem;
}

function carregarInformacoes(produto) {
    elementos.categoria.textContent = obterNomeCategoria(produto.categoria);
    elementos.nome.textContent = produto.nome;
    elementos.descricao.textContent = produto.descricao;

    carregarImagem(produto);
}

function limparMensagem() {
    elementos.erro.textContent = "";
    elementos.erro.hidden = true;
}

function exibirMensagem(mensagem) {
    elementos.erro.textContent = mensagem;
    elementos.erro.hidden = false;
}

function precoValido(preco) {
    return Number.isSafeInteger(preco) && preco > 0;
}

function acrescimoValido(preco) {
    return Number.isSafeInteger(preco) && preco >= 0;
}

function quantidadeValida(quantidade) {
    return (
        Number.isSafeInteger(quantidade) &&
        quantidade >= QUANTIDADE_MINIMA &&
        quantidade <= QUANTIDADE_MAXIMA
    );
}

function produtoPersonalizavel(produto) {
    return Boolean(
        produto &&
        produto.disponivel &&
        produto.tipo === "pizza" &&
        produto.personalizavel
    );
}

function obterTamanhosDisponiveis(produto) {
    if (!produtoPersonalizavel(produto) || !produto.precos) {
        return [];
    }

    return TAMANHOS.filter(tamanho =>
        Object.hasOwn(produto.precos, tamanho.id) &&
        precoValido(produto.precos[tamanho.id])
    );
}

function obterPrecoTamanho() {
    const permitido = obterTamanhosDisponiveis(produtoAtual)
        .some(tamanho => tamanho.id === tamanhoAtual);

    return permitido
        ? produtoAtual.precos[tamanhoAtual]
        : null;
}

function opcaoValida(opcao) {
    return Boolean(
        opcao &&
        typeof opcao.id === "string" &&
        opcao.id.trim() &&
        typeof opcao.nome === "string" &&
        opcao.nome.trim() &&
        acrescimoValido(opcao.precoCentavos)
    );
}

function obterBordasDisponiveis(produto) {
    if (!produtoPersonalizavel(produto)) {
        return [];
    }

    return listarBordasPermitidas(produto.id).filter(opcaoValida);
}

function obterPrecoBorda() {
    const borda = obterBordasDisponiveis(produtoAtual)
        .find(item => item.id === bordaAtual);

    return borda ? borda.precoCentavos : null;
}

function obterAdicionaisDisponiveis(produto) {
    if (!produtoPersonalizavel(produto)) {
        return [];
    }

    return listarAdicionaisPermitidos(produto.id).filter(opcaoValida);
}

function obterPrecoAdicionais() {
    const disponiveis = new Map(
        obterAdicionaisDisponiveis(produtoAtual)
            .map(adicional => [adicional.id, adicional])
    );

    let total = 0;

    for (const id of adicionaisSelecionados) {
        const adicional = disponiveis.get(id);

        if (!adicional) {
            return null;
        }

        total += adicional.precoCentavos;

        if (!acrescimoValido(total)) {
            return null;
        }
    }

    return total;
}

// Os valores permanecem em centavos durante todo o cálculo.
function calcularPrecoUnitario() {
    const base = obterPrecoTamanho();
    const borda = obterPrecoBorda();
    const adicionais = obterPrecoAdicionais();

    if (
        base === null ||
        borda === null ||
        adicionais === null
    ) {
        return null;
    }

    const preco = base + borda + adicionais;

    return precoValido(preco) ? preco : null;
}

function calcularPrecos() {
    const unitario = calcularPrecoUnitario();

    if (
        unitario === null ||
        !quantidadeValida(quantidadeAtual)
    ) {
        return null;
    }

    const total = unitario * quantidadeAtual;

    if (!precoValido(total)) {
        return null;
    }

    return { unitario, total };
}

function atualizarPrecos() {
    const precos = calcularPrecos();

    if (!precos) {
        elementos.precoUnitario.textContent = formatarMoeda(0);
        elementos.precoTotal.textContent = formatarMoeda(0);
        elementos.resumoPrecos.hidden = true;

        exibirMensagem(
            "Não foi possível calcular o preço desta configuração."
        );

        return false;
    }

    elementos.precoUnitario.textContent = formatarMoeda(
        precos.unitario
    );

    elementos.precoTotal.textContent = formatarMoeda(
        precos.total
    );

    elementos.resumoPrecos.hidden = false;

    limparMensagem();

    return true;
}

function criarSpan(classe, texto) {
    const span = document.createElement("span");

    span.className = classe;
    span.textContent = texto;

    return span;
}

function criarRadio(nome, id, selecionado) {
    const input = document.createElement("input");

    input.type = "radio";
    input.name = nome;
    input.value = id;
    input.required = true;
    input.checked = selecionado;

    return input;
}

function criarCheckbox(nome, id, selecionado) {
    const input = document.createElement("input");

    input.type = "checkbox";
    input.name = nome;
    input.value = id;
    input.checked = selecionado;

    return input;
}

function criarOpcaoTamanho(tamanho, produto) {
    const opcao = document.createElement("label");
    opcao.className = "customization-size-option";

    opcao.append(
        criarRadio(
            "tamanho",
            tamanho.id,
            tamanho.id === tamanhoAtual
        ),
        criarSpan("customization-size-code", tamanho.id),
        criarSpan("customization-size-name", tamanho.nome),
        criarSpan("customization-size-details", `${tamanho.diametro} cm`),
        criarSpan("customization-size-details", `${tamanho.fatias} fatias`),
        criarSpan(
            "customization-size-price",
            formatarMoeda(produto.precos[tamanho.id])
        )
    );

    return opcao;
}

function carregarTamanhos(produto) {
    const tamanhos = obterTamanhosDisponiveis(produto);

    elementos.opcoesTamanho.replaceChildren();
    elementos.tamanho.hidden = tamanhos.length === 0;

    tamanhoAtual = null;

    if (tamanhos.length === 0) {
        return false;
    }

    const padrao = tamanhos.find(
        tamanho => tamanho.id === TAMANHO_PADRAO
    );

    tamanhoAtual = padrao?.id || tamanhos[0].id;

    const fragmento = document.createDocumentFragment();

    for (const tamanho of tamanhos) {
        fragmento.appendChild(criarOpcaoTamanho(tamanho, produto));
    }

    elementos.opcoesTamanho.replaceChildren(fragmento);

    return true;
}

function selecionarTamanho(tamanhoId) {
    const permitido = obterTamanhosDisponiveis(produtoAtual)
        .some(tamanho => tamanho.id === tamanhoId);

    if (!permitido) {
        return false;
    }

    tamanhoAtual = tamanhoId;
    atualizarPrecos();

    return true;
}

function criarOpcaoComPreco(input, nome, descricao, precoCentavos) {
    const opcao = document.createElement("label");
    opcao.className = "customization-option";

    const info = document.createElement("span");
    info.className = "customization-option-info";

    info.append(criarSpan("customization-option-name", nome));

    if (descricao) {
        info.append(
            criarSpan("customization-option-description", descricao)
        );
    }

    const gratis = precoCentavos === 0;

    const preco = criarSpan(
        "customization-option-price",
        gratis ? "Grátis" : `+ ${formatarMoeda(precoCentavos)}`
    );

    preco.classList.toggle("is-free", gratis);

    opcao.append(input, info, preco);

    return opcao;
}

function criarOpcaoBorda(borda) {
    const input = criarRadio(
        "borda",
        borda.id,
        borda.id === bordaAtual
    );

    const descricao = borda.id === BORDA_PADRAO
        ? "Sem recheio adicional"
        : "Borda recheada";

    return criarOpcaoComPreco(
        input,
        borda.nome,
        descricao,
        borda.precoCentavos
    );
}

function carregarBordas(produto) {
    const bordas = obterBordasDisponiveis(produto);

    elementos.opcoesBorda.replaceChildren();
    elementos.borda.hidden = bordas.length === 0;

    bordaAtual = null;

    if (bordas.length === 0) {
        return false;
    }

    const padrao = bordas.find(
        borda => borda.id === BORDA_PADRAO
    );

    bordaAtual = padrao?.id || bordas[0].id;

    const fragmento = document.createDocumentFragment();

    for (const borda of bordas) {
        fragmento.appendChild(criarOpcaoBorda(borda));
    }

    elementos.opcoesBorda.replaceChildren(fragmento);

    return true;
}

function selecionarBorda(bordaId) {
    const permitida = obterBordasDisponiveis(produtoAtual)
        .some(borda => borda.id === bordaId);

    if (!permitida) {
        return false;
    }

    bordaAtual = bordaId;
    atualizarPrecos();

    return true;
}

function criarOpcaoAdicional(adicional) {
    const input = criarCheckbox(
        "adicionais",
        adicional.id,
        adicionaisSelecionados.has(adicional.id)
    );

    return criarOpcaoComPreco(
        input,
        adicional.nome,
        "",
        adicional.precoCentavos
    );
}

function carregarAdicionais(produto) {
    const adicionais = obterAdicionaisDisponiveis(produto);

    adicionaisSelecionados.clear();
    elementos.opcoesAdicionais.replaceChildren();
    elementos.adicionais.hidden = adicionais.length === 0;

    if (adicionais.length === 0) {
        return;
    }

    const fragmento = document.createDocumentFragment();

    for (const adicional of adicionais) {
        fragmento.appendChild(criarOpcaoAdicional(adicional));
    }

    elementos.opcoesAdicionais.replaceChildren(fragmento);
}

function selecionarAdicional(adicionalId, selecionado) {
    const permitido = obterAdicionaisDisponiveis(produtoAtual)
        .some(adicional => adicional.id === adicionalId);

    if (!permitido) {
        return false;
    }

    if (selecionado) {
        adicionaisSelecionados.add(adicionalId);
    } else {
        adicionaisSelecionados.delete(adicionalId);
    }

    atualizarPrecos();

    return true;
}

function atualizarContadorObservacoes() {
    const campo = elementos.observacoes;

    if (campo.value.length > LIMITE_OBSERVACOES) {
        campo.value = campo.value.slice(0, LIMITE_OBSERVACOES);
    }

    const quantidade = campo.value.length;

    elementos.contadorObservacoes.textContent =
        `${quantidade}/${LIMITE_OBSERVACOES} caracteres`;
}

function prepararObservacoes() {
    const campo = elementos.observacoes;

    campo.value = "";
    campo.disabled = false;
    campo.required = false;
    campo.maxLength = LIMITE_OBSERVACOES;

    const secao = campo.closest(".customization-section");

    if (secao) {
        secao.hidden = false;
    }

    atualizarContadorObservacoes();
}

function atualizarControlesQuantidade() {
    elementos.quantidade.textContent = String(quantidadeAtual);

    elementos.diminuir.disabled =
        quantidadeAtual <= QUANTIDADE_MINIMA;

    elementos.aumentar.disabled =
        quantidadeAtual >= QUANTIDADE_MAXIMA;
}

function prepararQuantidade() {
    quantidadeAtual = QUANTIDADE_MINIMA;

    const secao = elementos.quantidade.closest(
        ".customization-quantity-section"
    );

    if (secao) {
        secao.hidden = false;
    }

    atualizarControlesQuantidade();
}

function alterarQuantidade(novaQuantidade) {
    if (
        !personalizacaoEstaAberta() ||
        !produtoAtual ||
        !quantidadeValida(novaQuantidade)
    ) {
        return false;
    }

    quantidadeAtual = novaQuantidade;

    atualizarControlesQuantidade();
    atualizarPrecos();

    return true;
}

function sincronizarSelecao(recipiente, nome, valor) {
    const opcoes = recipiente.querySelectorAll(
        `input[type="radio"][name="${nome}"]`
    );

    for (const input of opcoes) {
        input.checked = input.value === valor;
    }
}

function sincronizarAdicionais() {
    const opcoes = elementos.opcoesAdicionais.querySelectorAll(
        'input[type="checkbox"][name="adicionais"]'
    );

    for (const input of opcoes) {
        input.checked = adicionaisSelecionados.has(input.value);
    }
}

function limparConfiguracao() {
    tamanhoAtual = null;
    bordaAtual = null;
    quantidadeAtual = QUANTIDADE_MINIMA;

    adicionaisSelecionados.clear();

    if (elementos) {
        elementos.observacoes.value = "";

        atualizarContadorObservacoes();
        atualizarControlesQuantidade();
    }
}

function prepararControles() {
    elementos.formulario.reset();

    limparMensagem();
    limparConfiguracao();

    elementos.opcoesTamanho.replaceChildren();
    elementos.opcoesBorda.replaceChildren();
    elementos.opcoesAdicionais.replaceChildren();

    elementos.tamanho.hidden = true;
    elementos.borda.hidden = true;
    elementos.adicionais.hidden = true;

    prepararObservacoes();
    prepararQuantidade();

    elementos.precoUnitario.textContent = formatarMoeda(0);
    elementos.precoTotal.textContent = formatarMoeda(0);
    elementos.resumoPrecos.hidden = true;

    // A confirmação será liberada após a integração com o carrinho.
    elementos.adicionar.disabled = true;
}

export function abrirPersonalizacao(produtoId, origem = null) {
    const produto = buscarProduto(produtoId);

    if (!produtoPersonalizavel(produto)) {
        console.warn(
            "[Forno & Massa] Produto indisponível para personalização."
        );
        return false;
    }

    if (!inicializarPersonalizacao()) {
        return false;
    }

    if (document.querySelector("dialog[open]")) {
        return false;
    }

    posicaoAnterior = {
        x: window.scrollX,
        y: window.scrollY
    };

    elementoOrigem = origem instanceof HTMLElement
        ? origem
        : localizarBotaoProduto(produto.id);

    produtoAtual = produto;
    pressionouFundo = false;

    prepararControles();
    carregarInformacoes(produto);
    carregarTamanhos(produto);
    carregarBordas(produto);
    carregarAdicionais(produto);
    atualizarPrecos();

    try {
        elementos.dialogo.showModal();
    } catch (erro) {
        produtoAtual = null;
        elementoOrigem = null;

        limparConfiguracao();

        console.warn(
            "[Forno & Massa] Falha ao abrir personalização.",
            erro
        );

        return false;
    }

    elementos.conteudo.scrollTop = 0;
    focarSemRolar(elementos.fechar);

    return true;
}

export function fecharPersonalizacao() {
    if (!personalizacaoEstaAberta()) {
        return false;
    }

    elementos.dialogo.close();

    return true;
}

function restaurarPagina() {
    if (personalizacaoEstaAberta()) {
        return;
    }

    const origem = elementoOrigem;
    const produtoId = produtoAtual?.id;
    const posicao = { ...posicaoAnterior };

    produtoAtual = null;
    elementoOrigem = null;
    pressionouFundo = false;

    limparConfiguracao();

    if (document.querySelector("dialog[open]")) {
        return;
    }

    if (!focarSemRolar(origem) && produtoId) {
        focarSemRolar(localizarBotaoProduto(produtoId));
    }

    window.scrollTo({
        left: posicao.x,
        top: posicao.y,
        behavior: "instant"
    });
}

function eventoForaDaJanela(evento) {
    if (evento.target !== elementos.dialogo) {
        return false;
    }

    const limites = elementos.dialogo.getBoundingClientRect();

    return (
        evento.clientX < limites.left ||
        evento.clientX > limites.right ||
        evento.clientY < limites.top ||
        evento.clientY > limites.bottom
    );
}

function configurarSelecao(
    recipiente,
    nome,
    selecionar,
    obterAtual,
    mensagem
) {
    recipiente.addEventListener("change", evento => {
        const input = evento.target;

        if (
            !personalizacaoEstaAberta() ||
            !(input instanceof HTMLInputElement) ||
            input.type !== "radio" ||
            input.name !== nome ||
            !input.checked
        ) {
            return;
        }

        if (!selecionar(input.value)) {
            sincronizarSelecao(recipiente, nome, obterAtual());
            exibirMensagem(mensagem);
        }
    });
}

function configurarEventosAdicionais() {
    elementos.opcoesAdicionais.addEventListener("change", evento => {
        const input = evento.target;

        if (
            !personalizacaoEstaAberta() ||
            !(input instanceof HTMLInputElement) ||
            input.type !== "checkbox" ||
            input.name !== "adicionais"
        ) {
            return;
        }

        if (!selecionarAdicional(input.value, input.checked)) {
            sincronizarAdicionais();

            exibirMensagem(
                "O ingrediente selecionado não está disponível para esta pizza."
            );
        }
    });
}

function configurarEventosObservacoes() {
    elementos.observacoes.addEventListener("input", () => {
        if (personalizacaoEstaAberta()) {
            atualizarContadorObservacoes();
        }
    });
}

function configurarEventosQuantidade() {
    elementos.diminuir.addEventListener("click", () => {
        const alterada = alterarQuantidade(quantidadeAtual - 1);

        if (alterada && elementos.diminuir.disabled) {
            focarSemRolar(elementos.aumentar);
        }
    });

    elementos.aumentar.addEventListener("click", () => {
        const alterada = alterarQuantidade(quantidadeAtual + 1);

        if (alterada && elementos.aumentar.disabled) {
            focarSemRolar(elementos.diminuir);
        }
    });
}

function configurarEventos() {
    configurarSelecao(
        elementos.opcoesTamanho,
        "tamanho",
        selecionarTamanho,
        () => tamanhoAtual,
        "O tamanho selecionado não está disponível."
    );

    configurarSelecao(
        elementos.opcoesBorda,
        "borda",
        selecionarBorda,
        () => bordaAtual,
        "A borda selecionada não está disponível para esta pizza."
    );

    configurarEventosAdicionais();
    configurarEventosObservacoes();
    configurarEventosQuantidade();

    elementos.fechar.addEventListener("click", fecharPersonalizacao);
    elementos.cancelar.addEventListener("click", fecharPersonalizacao);

    elementos.dialogo.addEventListener("cancel", evento => {
        evento.preventDefault();
        fecharPersonalizacao();
    });

    elementos.dialogo.addEventListener("pointerdown", evento => {
        pressionouFundo = eventoForaDaJanela(evento);
    });

    elementos.dialogo.addEventListener("pointercancel", () => {
        pressionouFundo = false;
    });

    elementos.dialogo.addEventListener("click", evento => {
        const deveFechar =
            pressionouFundo && eventoForaDaJanela(evento);

        pressionouFundo = false;

        if (deveFechar) {
            fecharPersonalizacao();
        }
    });

    elementos.dialogo.addEventListener("close", restaurarPagina);

    elementos.formulario.addEventListener("submit", evento => {
        evento.preventDefault();
    });
}

export function inicializarPersonalizacao() {
    if (elementos) {
        return true;
    }

    const referencias = obterElementos();

    if (!estruturaValida(referencias)) {
        console.warn("[Forno & Massa] Personalização indisponível.");
        return false;
    }

    elementos = referencias;

    prepararControles();
    configurarEventos();

    console.info(
        "[Forno & Massa] Módulo de personalização inicializado."
    );

    return true;
}
