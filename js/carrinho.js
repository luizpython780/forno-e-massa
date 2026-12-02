
/* =========================================
   FORNO & MASSA
   DEVWEB - CARRINHO DE PEDIDOS
========================================= */

import {
    formatarMoeda,
    focarSemRolar
} from "./utils.js";

import {
    definirMenu
} from "./navegacao.js";

import {
    criarArmazenamento
} from "./armazenamento.js";


/* =========================================
   CONFIGURAÇÕES
========================================= */

const CONFIG = Object.freeze({
    storageKey: "forno-massa:carrinho:v1",
    quantidadeMaxima: 99
});

const armazenamento = criarArmazenamento(CONFIG);


/* =========================================
   ELEMENTOS DO DOM
========================================= */

const resumo = document.getElementById("order-summary");
const contador = document.getElementById("order-count");
const total = document.getElementById("order-total");
const finalizar = document.getElementById("finish-order");
const listaItens = document.getElementById("order-items");
const avisoCheckout = document.getElementById("checkout-notice");

const cartDialog = document.getElementById("cart-dialog");
const cartToggle = document.getElementById("cart-toggle");
const cartBadge = document.getElementById("cart-badge");
const cartClose = document.getElementById("cart-close");
const cartContent = document.getElementById("cart-content");
const cartEmpty = document.getElementById("cart-empty");
const cartContinue = document.getElementById("cart-continue");

const cartEmptyContinue = document.getElementById(
    "cart-empty-continue"
);

const cartOrderHost = document.getElementById(
    "cart-order-host"
);

const cartInlineHost = document.getElementById(
    "cart-inline-host"
);

const introducaoPedido = document.getElementById("pedido");


/* =========================================
   ESTADO DA APLICAÇÃO
========================================= */

// Dados dos produtos, independentes do HTML.

const catalogo = new Map();

// Botões encontrados na página atual.

const botoesProdutos = new Map();

// Produtos selecionados pelo cliente.

const carrinho = [];

let inicializado = false;

let catalogoCompletoCarregado = false;

let carrinhoLateralDisponivel = false;

let elementoAnteriorAoCarrinho = null;

let posicaoAnteriorDaPagina = {
    x: 0,
    y: 0
};


/* =========================================
   FUNÇÕES UTILITÁRIAS
========================================= */

function calcularQuantidadeTotal() {

    return carrinho.reduce(
        (soma, item) => soma + item.quantidade,
        0
    );
}

function calcularValorTotal() {

    return carrinho.reduce((soma, item) => {

        const produto = catalogo.get(item.id);

        if (!produto) {
            return soma;
        }

        return soma +
            produto.precoCentavos * item.quantidade;

    }, 0);
}

function precoValido(precoCentavos) {

    return (
        Number.isSafeInteger(precoCentavos) &&
        precoCentavos > 0
    );
}

export function carrinhoEstaAberto() {

    return Boolean(
        carrinhoLateralDisponivel &&
        cartDialog?.open
    );
}


/* =========================================
   CARREGAR CATÁLOGO OFICIAL
========================================= */

async function carregarCatalogoOficial() {

    catalogo.clear();

    try {

        const {
            listarProdutosDisponiveis
        } = await import("./catalogo.js");

        const produtos = listarProdutosDisponiveis();

        if (
            !Array.isArray(produtos) ||
            produtos.length === 0
        ) {

            throw new Error(
                "Catálogo vazio ou inválido."
            );
        }

        const registros = new Map();

        for (const produto of produtos) {

            if (!produto || typeof produto !== "object") {

                throw new Error(
                    "Produto inválido no catálogo."
                );
            }

            const id = produto.id;

            const nome = produto.nome;

            let precoCentavos;

            // Pizzas continuam utilizando o tamanho M
            // até a integração da personalização.

            if (produto.tipo === "pizza") {

                precoCentavos = produto.precos?.M;

            } else if (produto.tipo === "bebida") {

                precoCentavos = produto.precos?.UN;
            }

            if (
                typeof id !== "string" ||
                !id.trim() ||
                typeof nome !== "string" ||
                !nome.trim() ||
                !precoValido(precoCentavos) ||
                registros.has(id)
            ) {

                throw new Error(
                    `Dados inválidos para o produto ${id}.`
                );
            }

            registros.set(
                id,
                Object.freeze({
                    id,
                    nome,
                    precoCentavos
                })
            );
        }

        // Somente utilizar o catálogo após validar
        // todos os produtos disponíveis.

        registros.forEach((produto, id) => {

            catalogo.set(id, produto);
        });

        console.info(
            `[Forno & Massa] Carrinho reconhece ` +
            `${catalogo.size} produtos do catálogo oficial.`
        );

        return true;

    } catch (erro) {

        catalogo.clear();

        console.warn(
            "[Forno & Massa] Catálogo oficial indisponível. " +
            "Modo de contingência ativado.",
            erro
        );

        return false;
    }
}


/* =========================================
   REGISTRAR PRODUTO DE CONTINGÊNCIA

   Utilizado somente quando o catálogo
   oficial não puder ser carregado.
========================================= */

function registrarProdutoAlternativo(id, botao) {

    const nome = botao.dataset.name?.trim();

    const preco = Number(botao.dataset.price);

    const precoCentavos = Math.round(preco * 100);

    if (
        !id ||
        !nome ||
        !Number.isFinite(preco) ||
        !precoValido(precoCentavos)
    ) {

        return false;
    }

    const existente = catalogo.get(id);

    if (existente) {

        return (
            existente.nome === nome &&
            existente.precoCentavos === precoCentavos
        );
    }

    catalogo.set(
        id,
        Object.freeze({
            id,
            nome,
            precoCentavos
        })
    );

    return true;
}


/* =========================================
   REGISTRAR BOTÕES DA PÁGINA

   Um produto pode existir no catálogo
   mesmo sem possuir um botão no HTML.
========================================= */

function registrarBotoesProdutos() {

    botoesProdutos.clear();

    const botoes = document.querySelectorAll(
        ".pizza-card[data-product-id] .add-button"
    );

    botoes.forEach(botao => {

        const card = botao.closest(
            ".pizza-card[data-product-id]"
        );

        const id = card?.dataset.productId?.trim();

        if (!id) {

            botao.disabled = true;

            return;
        }

        if (!catalogoCompletoCarregado) {

            const registrado =
                registrarProdutoAlternativo(id, botao);

            if (!registrado) {

                botao.disabled = true;

                return;
            }
        }

        if (!catalogo.has(id)) {

            botao.disabled = true;

            console.warn(
                `[Forno & Massa] Produto não encontrado: ${id}`
            );

            return;
        }

        if (!botoesProdutos.has(id)) {

            botoesProdutos.set(id, []);
        }

        botoesProdutos.get(id).push(botao);

        botao.addEventListener("click", () => {

            adicionarProduto(id, botao);
        });
    });
}


/* =========================================
   ABRIR CARRINHO LATERAL
========================================= */

function abrirCarrinho(elementoOrigem = null) {

    if (
        !carrinhoLateralDisponivel ||
        cartDialog.open
    ) {

        return;
    }

    // Impedir dois diálogos abertos simultaneamente.

    if (document.querySelector("dialog[open]")) {

        return;
    }

    posicaoAnteriorDaPagina = {
        x: window.scrollX,
        y: window.scrollY
    };

    elementoAnteriorAoCarrinho =
        elementoOrigem instanceof HTMLElement
            ? elementoOrigem
            : document.activeElement;

    definirMenu(false);

    cartDialog.showModal();

    cartContent.scrollTop = 0;

    focarSemRolar(cartClose);
}


/* =========================================
   FECHAR CARRINHO LATERAL
========================================= */

function fecharCarrinho() {

    if (carrinhoEstaAberto()) {

        cartDialog.close();
    }
}


/* =========================================
   RESTAURAR POSIÇÃO DA PÁGINA
========================================= */

function restaurarPosicaoDaPagina() {

    if (cartDialog.open) {
        return;
    }

    const elementoOriginal =
        elementoAnteriorAoCarrinho;

    elementoAnteriorAoCarrinho = null;

    if (document.querySelector("dialog[open]")) {

        return;
    }

    const focoRestaurado = focarSemRolar(
        elementoOriginal
    );

    if (!focoRestaurado) {

        focarSemRolar(cartToggle);
    }

    window.scrollTo({
        left: posicaoAnteriorDaPagina.x,
        top: posicaoAnteriorDaPagina.y,
        behavior: "instant"
    });
}


/* =========================================
   CONFIGURAR CARRINHO LATERAL
========================================= */

function configurarCarrinhoLateral() {

    if (
        !cartDialog ||
        typeof cartDialog.showModal !== "function" ||
        !cartToggle ||
        !cartBadge ||
        !cartClose ||
        !cartContent ||
        !cartEmpty ||
        !cartContinue ||
        !cartEmptyContinue ||
        !cartOrderHost ||
        !cartInlineHost
    ) {

        console.warn(
            "[Forno & Massa] Carrinho lateral indisponível. " +
            "O carrinho convencional será mantido."
        );

        return;
    }

    // Mover o resumo existente para o painel.

    cartOrderHost.appendChild(resumo);

    cartInlineHost.hidden = true;

    carrinhoLateralDisponivel = true;

    cartToggle.hidden = false;

    if (introducaoPedido) {

        introducaoPedido.textContent =
            "Adicione seus produtos favoritos e " +
            "acompanhe seu pedido pelo carrinho.";
    }

    // Abertura pelo cabeçalho.

    cartToggle.addEventListener("click", () => {

        abrirCarrinho(cartToggle);
    });

    // Abertura pelos links de navegação.

    document.querySelectorAll("[data-cart-open]")
        .forEach(link => {

            link.addEventListener("click", evento => {

                evento.preventDefault();

                abrirCarrinho(link);
            });
        });

    // Controles de fechamento.

    cartClose.addEventListener(
        "click",
        fecharCarrinho
    );

    cartContinue.addEventListener(
        "click",
        fecharCarrinho
    );

    cartEmptyContinue.addEventListener(
        "click",
        fecharCarrinho
    );

    // Fechar pela tecla Escape.

    cartDialog.addEventListener("cancel", evento => {

        evento.preventDefault();

        fecharCarrinho();
    });

    // Fechar ao clicar no fundo.

    let pressionouFundo = false;

    function eventoForaDoPainel(evento) {

        const limites =
            cartDialog.getBoundingClientRect();

        return (
            evento.target === cartDialog &&
            (
                evento.clientX < limites.left ||
                evento.clientX > limites.right ||
                evento.clientY < limites.top ||
                evento.clientY > limites.bottom
            )
        );
    }

    cartDialog.addEventListener(
        "pointerdown",
        evento => {

            pressionouFundo =
                eventoForaDoPainel(evento);
        }
    );

    cartDialog.addEventListener(
        "pointercancel",
        () => {

            pressionouFundo = false;
        }
    );

    cartDialog.addEventListener("click", evento => {

        const deveFechar =
            pressionouFundo &&
            eventoForaDoPainel(evento);

        pressionouFundo = false;

        if (deveFechar) {

            fecharCarrinho();
        }
    });

    cartDialog.addEventListener("close", () => {

        pressionouFundo = false;

        restaurarPosicaoDaPagina();
    });
}


/* =========================================
   CONTADOR DO CABEÇALHO
========================================= */

function atualizarContadorCabecalho() {

    if (!carrinhoLateralDisponivel) {

        return;
    }

    const quantidade = calcularQuantidadeTotal();

    const descricao =
        quantidade === 1 ? "item" : "itens";

    cartBadge.textContent = String(quantidade);

    cartToggle.setAttribute(
        "aria-label",
        `Abrir carrinho, ${quantidade} ${descricao}`
    );
}


/* =========================================
   ADICIONAR PRODUTO
========================================= */

function adicionarProduto(
    id,
    elementoOrigem = null
) {

    if (!catalogo.has(id)) {

        return;
    }

    const produtoExistente = carrinho.find(
        item => item.id === id
    );

    if (produtoExistente) {

        if (
            produtoExistente.quantidade >=
            CONFIG.quantidadeMaxima
        ) {

            return;
        }

        produtoExistente.quantidade++;

    } else {

        carrinho.push({
            id,
            quantidade: 1
        });
    }

    atualizarCarrinho();

    abrirCarrinho(elementoOrigem);
}


/* =========================================
   AUMENTAR QUANTIDADE
========================================= */

function aumentarQuantidade(id) {

    const produto = carrinho.find(
        item => item.id === id
    );

    if (!produto) {
        return;
    }

    if (
        produto.quantidade >=
        CONFIG.quantidadeMaxima
    ) {

        return;
    }

    produto.quantidade++;

    atualizarCarrinho();
}


/* =========================================
   DIMINUIR QUANTIDADE
========================================= */

function diminuirQuantidade(id) {

    const indice = carrinho.findIndex(
        item => item.id === id
    );

    if (indice === -1) {

        return;
    }

    carrinho[indice].quantidade--;

    if (carrinho[indice].quantidade <= 0) {

        carrinho.splice(indice, 1);
    }

    atualizarCarrinho();
}


/* =========================================
   REMOVER PRODUTO
========================================= */

function removerProduto(id) {

    const indice = carrinho.findIndex(
        item => item.id === id
    );

    if (indice === -1) {

        return;
    }

    carrinho.splice(indice, 1);

    atualizarCarrinho();
}


/* =========================================
   EVENTOS DO CARRINHO
========================================= */

function configurarEventosCarrinho() {

    listaItens.addEventListener("click", evento => {

        if (!(evento.target instanceof Element)) {

            return;
        }

        const botao = evento.target.closest(
            "button[data-action][data-product-id]"
        );

        if (
            !botao ||
            !listaItens.contains(botao) ||
            botao.disabled
        ) {

            return;
        }

        const id = botao.dataset.productId;

        const acao = botao.dataset.action;

        if (!catalogo.has(id)) {

            return;
        }

        // Guardar foco e rolagem.

        const elementoAtivo = document.activeElement;

        const tinhaFoco =
            elementoAtivo === botao ||
            listaItens.contains(elementoAtivo);

        const indiceOriginal = carrinho.findIndex(
            item => item.id === id
        );

        const posicaoInterna = carrinhoEstaAberto()
            ? cartContent.scrollTop
            : 0;

        // Executar ação.

        switch (acao) {

            case "increase":

                aumentarQuantidade(id);

                break;

            case "decrease":

                diminuirQuantidade(id);

                break;

            case "remove":

                removerProduto(id);

                break;

            default:

                return;
        }

        // Restaurar foco.

        if (tinhaFoco) {

            restaurarFoco(
                id,
                acao,
                indiceOriginal
            );
        }

        // Restaurar rolagem interna.

        if (carrinhoEstaAberto()) {

            cartContent.scrollTop =
                carrinho.length > 0
                    ? posicaoInterna
                    : 0;
        }
    });
}


/* =========================================
   RESTAURAR FOCO DOS CONTROLES
========================================= */

function restaurarFoco(
    id,
    acao,
    indiceOriginal
) {

    const controles = Array.from(
        listaItens.querySelectorAll(
            "button[data-product-id]"
        )
    ).filter(botao => !botao.disabled);

    // Procurar controles do mesmo produto.

    const mesmoProduto = controles.filter(
        botao => botao.dataset.productId === id
    );

    const controleOriginal = mesmoProduto.find(
        botao => botao.dataset.action === acao
    );

    if (focarSemRolar(controleOriginal)) {

        return;
    }

    if (focarSemRolar(mesmoProduto[0])) {

        return;
    }

    // Procurar o próximo produto ou o anterior.

    if (carrinho.length > 0) {

        const indiceDestino = Math.max(
            0,
            Math.min(
                indiceOriginal,
                carrinho.length - 1
            )
        );

        const produtoDestino =
            carrinho[indiceDestino];

        const proximoControle = controles.find(
            botao =>
                botao.dataset.productId === produtoDestino.id &&
                botao.dataset.action === acao
        );

        const controleAlternativo = controles.find(
            botao =>
                botao.dataset.productId === produtoDestino.id
        );

        if (focarSemRolar(proximoControle)) {

            return;
        }

        if (focarSemRolar(controleAlternativo)) {

            return;
        }
    }

    // Carrinho vazio ou ausência de controles.

    if (carrinhoEstaAberto()) {

        if (
            carrinho.length === 0 &&
            focarSemRolar(cartEmptyContinue)
        ) {

            return;
        }

        focarSemRolar(cartClose);

        return;
    }

    // Procurar algum botão do produto na página.

    const botoes = botoesProdutos.get(id) || [];

    for (const botao of botoes) {

        if (focarSemRolar(botao)) {

            return;
        }
    }

    focarSemRolar(cartToggle);
}


/* =========================================
   CRIAR BOTÕES DO CARRINHO
========================================= */

function criarBotaoCarrinho(
    classe,
    texto,
    acao,
    id,
    descricao
) {

    const botao = document.createElement("button");

    botao.type = "button";

    botao.className = classe;

    botao.textContent = texto;

    botao.dataset.action = acao;

    botao.dataset.productId = id;

    botao.setAttribute("aria-label", descricao);

    return botao;
}


/* =========================================
   CRIAR ITEM DO CARRINHO
========================================= */

function criarItemCarrinho(item) {

    const produto = catalogo.get(item.id);

    if (!produto) {

        return null;
    }

    const elemento = document.createElement("div");

    elemento.className = "order-item";

    const informacoes = document.createElement("div");

    informacoes.className = "order-item-info";

    // Nome do produto.

    const nome = document.createElement("strong");

    nome.textContent = produto.nome;

    // Preço unitário.

    const preco = document.createElement("span");

    preco.textContent =
        `${formatarMoeda(produto.precoCentavos)} cada`;

    // Controles de quantidade.

    const controles = document.createElement("div");

    controles.className = "quantity-controls";

    controles.setAttribute("role", "group");

    controles.setAttribute(
        "aria-label",
        `Quantidade de ${produto.nome}`
    );

    const diminuir = criarBotaoCarrinho(
        "decrease-button",
        "−",
        "decrease",
        produto.id,
        `Diminuir quantidade de ${produto.nome}`
    );

    const quantidade = document.createElement("strong");

    quantidade.textContent = String(item.quantidade);

    const aumentar = criarBotaoCarrinho(
        "increase-button",
        "+",
        "increase",
        produto.id,
        `Aumentar quantidade de ${produto.nome}`
    );

    aumentar.disabled =
        item.quantidade >= CONFIG.quantidadeMaxima;

    controles.append(
        diminuir,
        quantidade,
        aumentar
    );

    // Subtotal.

    const subtotal = document.createElement("span");

    subtotal.textContent = formatarMoeda(
        produto.precoCentavos * item.quantidade
    );

    // Botão de remoção.

    const remover = criarBotaoCarrinho(
        "remove-button",
        "Remover",
        "remove",
        produto.id,
        `Remover ${produto.nome} do pedido`
    );

    // Montar item.

    informacoes.append(
        nome,
        preco,
        controles,
        subtotal
    );

    elemento.append(
        informacoes,
        remover
    );

    return elemento;
}


/* =========================================
   ATUALIZAR BOTÕES DOS PRODUTOS
========================================= */

function atualizarBotoesProdutos() {

    botoesProdutos.forEach((botoes, id) => {

        const produto = catalogo.get(id);

        if (!produto) {

            return;
        }

        const item = carrinho.find(
            registro => registro.id === id
        );

        const limiteAtingido =
            (item?.quantidade || 0) >=
            CONFIG.quantidadeMaxima;

        botoes.forEach(botao => {

            botao.disabled = limiteAtingido;

            botao.setAttribute(
                "aria-label",
                limiteAtingido
                    ? `Limite atingido para ${produto.nome}`
                    : `Adicionar ${produto.nome} ao pedido`
            );
        });
    });
}


/* =========================================
   ATUALIZAR INTERFACE DO CARRINHO
========================================= */

function atualizarCarrinho(salvar = true) {

    const quantidadeTotal =
        calcularQuantidadeTotal();

    const valorTotal =
        calcularValorTotal();

    const carrinhoVazio =
        carrinho.length === 0;

    // Contador e valor total.

    contador.textContent =
        `${quantidadeTotal} ${
            quantidadeTotal === 1 ? "item" : "itens"
        }`;

    total.textContent =
        `Total: ${formatarMoeda(valorTotal)}`;

    // Renderizar produtos.

    const fragmento =
        document.createDocumentFragment();

    carrinho.forEach(item => {

        const elemento = criarItemCarrinho(item);

        if (elemento) {

            fragmento.appendChild(elemento);
        }
    });

    listaItens.replaceChildren(fragmento);

    // Visibilidade do resumo.

    resumo.hidden = carrinhoVazio;

    finalizar.disabled = carrinhoVazio;

    finalizar.textContent = "Simular finalização ↗";

    // Estado do carrinho lateral.

    if (carrinhoLateralDisponivel) {

        cartEmpty.hidden = !carrinhoVazio;

        cartOrderHost.hidden = carrinhoVazio;

        cartContinue.hidden = carrinhoVazio;
    }

    atualizarContadorCabecalho();

    atualizarBotoesProdutos();

    // Aviso demonstrativo.

    if (avisoCheckout) {

        if (catalogoCompletoCarregado) {

            avisoCheckout.textContent =
                "Ambiente demonstrativo. " +
                "Nenhum pedido ou pagamento real será realizado.";

        } else {

            avisoCheckout.textContent =
                "Catálogo completo temporariamente indisponível. " +
                "Alterações no carrinho não serão salvas. " +
                "Nenhum pedido real será realizado.";
        }
    }

    // Salvar somente quando o catálogo estiver completo.

    if (salvar) {

        armazenamento.salvarCarrinho(
            carrinho,
            catalogoCompletoCarregado
        );
    }
}


/* =========================================
   SINCRONIZAR CARRINHO

   Atualiza os dados quando o usuário
   retorna a uma página anteriormente
   aberta ou altera o carrinho em outra aba.
========================================= */

function sincronizarCarrinho(limpar = false) {

    if (!catalogoCompletoCarregado) {

        return;
    }

    const elementoAtivo = document.activeElement;

    const tinhaFoco =
        listaItens.contains(elementoAtivo);

    const id = tinhaFoco
        ? elementoAtivo.dataset.productId
        : null;

    const acao = tinhaFoco
        ? elementoAtivo.dataset.action
        : null;

    const indiceOriginal = carrinho.findIndex(
        item => item.id === id
    );

    const posicaoInterna = carrinhoEstaAberto()
        ? cartContent.scrollTop
        : 0;

    if (limpar) {

        carrinho.length = 0;

    } else {

        armazenamento.carregarCarrinho(
            catalogo,
            carrinho
        );
    }

    // Não gravar novamente durante a sincronização.

    atualizarCarrinho(false);

    if (tinhaFoco) {

        restaurarFoco(
            id,
            acao,
            indiceOriginal
        );
    }

    if (carrinhoEstaAberto()) {

        cartContent.scrollTop =
            carrinho.length > 0
                ? posicaoInterna
                : 0;
    }
}


/* =========================================
   EVENTOS DE SINCRONIZAÇÃO
========================================= */

function configurarSincronizacao() {

    // Retorno de uma página pelo cache de navegação.

    window.addEventListener("pageshow", evento => {

        if (evento.persisted) {

            sincronizarCarrinho();
        }
    });

    // Alterações feitas em outra aba.

    window.addEventListener("storage", evento => {

        if (
            evento.key !== CONFIG.storageKey &&
            evento.key !== null
        ) {

            return;
        }

        try {

            if (
                evento.storageArea !==
                window.localStorage
            ) {

                return;
            }

        } catch {

            return;
        }

        sincronizarCarrinho(
            evento.newValue === null
        );
    });
}


/* =========================================
   FINALIZAÇÃO DEMONSTRATIVA
========================================= */

function configurarFinalizacao() {

    finalizar.addEventListener("click", () => {

        if (carrinho.length === 0) {

            return;
        }

        const quantidade =
            calcularQuantidadeTotal();

        const valor = formatarMoeda(
            calcularValorTotal()
        );

        if (avisoCheckout) {

            avisoCheckout.textContent =
                `Simulação concluída! ` +
                `Seu pedido possui ${quantidade} ` +
                `${quantidade === 1 ? "item" : "itens"}, ` +
                `no valor de ${valor}. ` +
                `Nenhum pedido foi enviado.`;
        }
    });
}


/* =========================================
   INICIALIZAR CARRINHO
========================================= */

export async function inicializarCarrinho() {

    if (inicializado) {

        return true;
    }

    // Verificar elementos essenciais do resumo.

    if (
        !resumo ||
        !contador ||
        !total ||
        !finalizar ||
        !listaItens
    ) {

        console.warn(
            "[Forno & Massa] Estrutura do carrinho " +
            "indisponível nesta página."
        );

        return false;
    }

    // Carregar todos os produtos do catálogo.

    catalogoCompletoCarregado =
        await carregarCatalogoOficial();

    // Registrar somente os botões presentes.

    registrarBotoesProdutos();

    // Recuperar pedidos armazenados.

    armazenamento.carregarCarrinho(
        catalogo,
        carrinho
    );

    // Configurar interface e eventos.

    configurarCarrinhoLateral();

    configurarEventosCarrinho();

    configurarFinalizacao();

    configurarSincronizacao();

    // Configurar avisos acessíveis.

    if (avisoCheckout) {

        avisoCheckout.setAttribute(
            "role",
            "status"
        );

        avisoCheckout.setAttribute(
            "aria-live",
            "polite"
        );
    }

    // Atualizar interface sem sobrescrever dados.

    atualizarCarrinho(false);

    inicializado = true;

    console.info(
        "[Forno & Massa] Carrinho inicializado."
    );

    return true;
}


/* =========================================
   FIM DO MÓDULO
========================================= */
