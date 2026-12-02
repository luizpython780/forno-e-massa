
/* =========================================
   FORNO & MASSA
   DEVWEB - INICIALIZAÇÃO DA APLICAÇÃO
========================================= */

import {
    inicializarNavegacao
} from "./navegacao.js";

import {
    inicializarCarrinho,
    carrinhoEstaAberto
} from "./carrinho.js";


/* =========================================
   CARREGAR CARDÁPIO DINÂMICO
========================================= */

async function carregarCardapioDinamico() {

    const recipiente = document.getElementById(
        "product-grid"
    );

    // Páginas sem cardápio completo não precisam
    // renderizar todos os produtos.

    if (!recipiente) {

        return false;
    }

    try {

        const {
            renderizarCardapio
        } = await import("./cardapio.js");

        const quantidadeProdutos =
            renderizarCardapio();

        console.info(
            `[Forno & Massa] ${quantidadeProdutos} ` +
            `produtos carregados.`
        );

        return true;

    } catch (erro) {

        console.warn(
            "[Forno & Massa] Não foi possível " +
            "carregar o cardápio completo.",
            erro
        );

        return false;
    }
}


/* =========================================
   INICIALIZAR APLICAÇÃO
========================================= */

async function inicializarAplicacao() {

    inicializarNavegacao(() => {

        return (
            carrinhoEstaAberto() ||
            Boolean(
                document.querySelector("dialog[open]")
            )
        );
    });

    // Renderizar cardápio quando necessário.

    await carregarCardapioDinamico();

    // O carrinho carrega o próprio catálogo,
    // independentemente da página atual.

    const carrinhoInicializado =
        await inicializarCarrinho();

    if (!carrinhoInicializado) {

        console.warn(
            "[Forno & Massa] Aplicação inicializada " +
            "sem o carrinho."
        );

        return;
    }

    console.info(
        "[Forno & Massa] Sistema inicializado."
    );
}

inicializarAplicacao().catch(erro => {

    console.error(
        "[Forno & Massa] Falha na inicialização.",
        erro
    );
});


/* =========================================
   FIM DO ARQUIVO
========================================= */
