# Travessia do Ik

Jogo de atravessar a rua com um gatinho. Do outro lado, uns filhotes perdidos esperam: quando o gato chega, aparece uma faixa de pedestre, os carros param e ele leva todos de volta para a caixinha de papelão (essa parte é uma animação, não precisa jogar). É um web app (PWA): instala no iPhone pelo Safari → Compartilhar → **Adicionar à Tela de Início**, abre em tela cheia e funciona offline.

**Jogar:** https://hdbjogo.github.io/travessia/

- **Visual** (Opções): **Isométrico** (3D, padrão), **Por cima** (3D visto de cima) ou **2D** (o desenho original, que também é usado se o aparelho não abrir 3D). No 3D a câmera segue o gato quando a tela é estreita.
- **Modelos 3D** (Opções): **Arredondados** (padrão) ou **Low poly** (gatos, carros e cenário com poucos polígonos, faces chapadas e as pelagens em blocos de cor).
- **Raças** (menu → Escolher raça, ou as setas ‹ › do menu): vira-lata caramelo, pretinho, siamês, persa, Maine Coon, sphynx, preto e branco, azul russo, tricolor, rajado cinza, bengal e branquinho (um olho de cada cor). Todos desenhados por código em `cats.js`; os filhotes saem de raças sorteadas.
- **Fases:** cada fase tem mais trânsito, mais rápido e mais filhotes (2 a 6). Duas avenidas de 5 faixas (carros, táxis, vans, caminhões, ônibus, motos, bicicletas e carrinhos de sorvete) com um canteiro no meio.
- **7 vidas**, como todo gato. Se for atropelado (fica tonto, nada de sangue), volta para o começo ou para o canteiro, se já tinha chegado nele. A cada 3 fases ganha uma vida de volta.
- **Pontos:** 10 por linha avançada, 50 por peixinho na rua, bônus de rapidez ao chegar do outro lado, 100 por filhote em casa e 50 × fase ao completar.
- **Poças** no canteiro: gato não pisa na água.
- **Controles:** toque para pular para frente, deslize para os lados ou para trás (ou ligue "Setas na tela" nas opções). Teclado: setas ou WASD, espaço pula, Esc/P pausa. Controle de videogame: direcional ou analógico, A pula, B volta, Start pausa; nos menus, o direcional anda entre os botões. Durante a animação do resgate, tocar ou apertar A acelera.
- Sons sintetizados (miau, buzina, pulo), vibração opcional, recorde salvo no aparelho.

Arquivos: `index.html` (visual e janelas), `game.js` (jogo, trânsito, resgate, controles, sons, desenho 2D), `cats.js` (raças e gatos 2D), `render3d.js` (3D com three.js: monta a rua, carros e gatos a partir dos modelos e cuida da câmera), `sw.js` (offline; mude `CACHE` ao publicar mudanças), `manifest.webmanifest` + ícones (`icon.svg` é a fonte; PNGs gerados com `rsvg-convert`).

**Modelos 3D (Blender):** feitos por código, em estilo low-poly "kawaii" (cabeça grande, formas suaves; carros de brinquedo com cantos chanfrados), em `blender/`:
- `gatos.py` → `models/gatos.glb` (12 raças sentadas; cada uma com corpo, cabeça, olhos e rabo separados para o jogo animar rabo, piscada e pulo; pelagens pintadas nos vértices) e as miniaturas `models/racas/*.png` do menu.
- `cenario.py` → `models/veiculos.glb` (carro, táxi, van, caminhão, ônibus, moto, bicicleta, carrinho de sorvete; o jogo pinta o material `pintura` de cada um e acende `lanterna` ao frear) e `models/cenario.glb` (caixa, peixe, poça, árvores, arbusto, poste, hidrante, 6 sobrados).
- Rodar: `flatpak run --filesystem=$PWD org.blender.Blender -b --factory-startup --python-exit-code 1 -P "$PWD/blender/gatos.py"` (e `cenario.py`). Com `-- --folha /tmp/folha.png` renderiza tudo lado a lado para conferir.
- Low poly: os mesmos scripts com `-- --low` geram `models/low/gatos.glb`, `veiculos.glb` e `cenario.glb` (menos segmentos, chanfros de um corte só, faces chapadas e uma cor por face). O jogo só baixa esses quando a opção é escolhida.
- `vendor/three.js` é só a parte do three.js que o jogo usa (licença MIT em `vendor/three-LICENSE.txt`); para gerar de novo: `tools/vendor.sh`.
- No celular o 3D junta o cenário parado numa malha por material e cada veículo em 3 malhas, para ficar leve.

Para testar sem jogar: `index.html?demo=jogo`, `?demo=resgate&r=4` (segundos de animação), `?demo=batida`, `?demo=racas`, `?demo=fim`; `&visual=iso|top|2d` escolhe o visual, `&low=1` usa os modelos low poly (o 3D precisa de servidor, ex.: `python3 -m http.server`).
