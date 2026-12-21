# Grab Free Games

[English](README.md) | **Português**

Extensão para Chrome que encontra os jogos pagos que ficaram de graça na Epic Games, na Steam, na GOG, na IndieGala e na Amazon Prime e resgata na conta logada no navegador. Outras lojas aparecem só com o link. Ela já se chamou De Graça (até a 1.1) e GrabZero (2.0 e 2.1).

<p>
  <img src="docs/ofertas.png" width="270" alt="Aba Ofertas com os jogos grátis, filtros por plataforma e seleção">
  <img src="docs/biblioteca.png" width="270" alt="Aba Biblioteca com os jogos resgatados e o total economizado">
  <img src="docs/claro.png" width="270" alt="Aba Ofertas no tema claro">
</p>

## Instalar
1. Baixe o arquivo `.zip` em [Releases](https://github.com/Ericklucenaa/grab-free-games/releases/latest) e extraia numa pasta que você não vá apagar.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `extensao`.
4. Fixe o ícone na barra e clique nele: o painel abre numa janela própria (para abrir preso ao ícone, como um menu, ligue **Abrir no botão da extensão** em Configurações, Aparência). A apresentação pergunta quais plataformas usar, confere os logins e deixa escolher entre resgatar só quando você pedir ou no automático.

## Usar
- **Ofertas:** filtre, busque e ordene; marque o que quer e clique em **Resgatar**. O **×** descarta um jogo (dá para trazer de volta). Desmarcado ou descartado nunca é resgatado, nem no automático. No fim vem um resumo, com **Tentar de novo** para o que falhou.
- **DLCs:** as de jogos que você tem entram na lista. As de jogos que faltam aparecem à parte, com o nome do jogo principal e o link dele.
- **Em breve:** próximas ofertas e lembretes. Só a Epic anuncia antes. O lembrete precisa do Chrome aberto.
- **Biblioteca:** o que já foi resgatado, quanto você economizou e **Exportar** (planilha CSV). Separa o que a loja confirmou do que você marcou.
- **Contas:** ligue e desligue plataformas, veja o login e use **Entrar** ou **Verificar**. Na Epic e na Amazon, verificar abre uma página por um instante.
- **Configurações** (engrenagem, abre numa aba): resgate automático (pede autorização e pode ser limitado por plataforma), frequência, avisos, idioma, tema, modo compacto e **Copiar diagnóstico**, para quando algo não funcionar.
- **Manter na frente** (alfinete): o painel fica por cima das outras janelas.
- **Teclado:** setas trocam de aba e `/` vai para a busca.

O total economizado soma só os preços que as lojas informam, cada moeda à parte.

### Idioma e país
A interface existe em inglês, português e espanhol. Ela começa no idioma do Chrome, ou em inglês se o Chrome estiver em outro. Dá para trocar na primeira tela ou em Configurações, na parte Aparência. As ofertas e os preços seguem o seu país, que a Steam descobre pela sua conta ou conexão.

O Grab Free Games é desenvolvido e usado no Brasil. Os outros países foram cobertos por testes com lojas simuladas e pela leitura das listas públicas de ofertas, não por resgates de verdade.

### Atualizar
A extensão confere o GitHub uma vez por dia e, quando sai versão nova, avisa com uma notificação e uma faixa no topo do painel, com o link que baixa o zip; também dá para abrir Configurações, Sobre, e clicar em **Verificar atualizações**. Troque os arquivos da pasta pelos da versão nova e abra o painel. Histórico e configurações continuam. Se mudar o código, altere a versão no `manifest.json`: a extensão se recarrega ao abrir o painel ou na próxima busca.

## Como funciona
- **Steam:** lê as ofertas com 100% de desconto, envia o formulário "Adicionar à conta" do pacote grátis e confere na biblioteca.
- **Epic:** lê a lista oficial de grátis, abre a página em segundo plano, clica em "Obter" e só confirma ("Add to library") com o preço zerado. Esse clique aceita o contrato e declara maioridade. Jogo fora da região é ignorado.
- **GOG:** lê a promoção na página inicial e pede o resgate. A GOG pode assinar a newsletter nesse pedido.
- **IndieGala:** lê `freebies.indiegala.com` e faz na página do jogo o mesmo pedido do botão "Add to library".
- **Amazon:** precisa de Prime. A consulta é feita de dentro da página do Luna, que abre por um instante em segundo plano a cada busca. Cada jogo tem um destino: app Amazon Games (direto), Epic (exige ligar as contas uma vez) ou um código para GOG e outras, que fica em Ofertas, no quadro **Falta ativar**.
- **Página que só funciona à vista:** se a loja parar de responder em segundo plano, a página vai para uma janelinha e, se preciso, vem para a frente por um instante.
- **Sem login:** a plataforma é pulada e um aviso no fim diz onde falta entrar. Depois de entrar pelo botão **Entrar**, os jogos pulados são resgatados.
- **Extras:** o GamerPower mostra grátis da Epic fora da lista semanal e de outras lojas.
- Captcha, idade, PIN e login ficam com você (contrato também, a menos que você ligue o aceite em Configurações): a página fica aberta e a extensão avisa.
- **Prazo e login da Steam:** o prazo vem da página do jogo. O login da Steam no navegador vence em 24 horas e só se renova quando uma página dela abre, então a extensão abre a loja escondida por alguns segundos, no máximo uma vez por dia.
- Nenhum dado da sua conta sai do navegador: não há servidor, senha guardada nem rastreamento.

## Antes de usar
- Precisa do Chrome 120 ou mais novo, com as contas das lojas já logadas.
- Algumas lojas restringem ferramentas automáticas nos termos de uso. Leia os da sua e use por sua conta.
- Projeto independente, sem ligação com Epic Games, Valve, GOG, IndieGala ou Amazon.

## Se uma loja mudar o site
Os textos e seletores das páginas ficam em `extensao/lojas/`, na função `passo…` de cada loja. Os textos da interface ficam em `extensao/idiomas/`, um arquivo por idioma.

## Testes
    node --test testes/regras.test.mjs
    python testes/ponta_a_ponta.py       # lojas falsas, não usa conta nenhuma
    python testes/escondida.py           # abas escondidas de verdade (o Playwright não simula isso)
    python testes/popup.py               # janela do painel
    python testes/capturas.py pasta pt   # capturas do painel (en, pt ou es)

Os testes em Python usam o Playwright com o Chromium dele e, nas lojas falsas, o `openssl`.

## Apoiar
Se a extensão te ajudou, dá para [pagar um café](https://buymeacoffee.com/ShiftF13).

A fonte Archivo é distribuída sob a SIL Open Font License 1.1 (`extensao/fontes/OFL.txt`).
