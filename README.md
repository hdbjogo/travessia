# Travessia do Ik

Jogo de atravessar a rua com um gatinho. Do outro lado, uns filhotes perdidos esperam: quando o gato chega, aparece uma faixa de pedestre, os carros param e ele leva todos de volta para a caixinha de papelão (essa parte é uma animação, não precisa jogar). É um web app (PWA): instala no iPhone pelo Safari → Compartilhar → **Adicionar à Tela de Início**, abre em tela cheia e funciona offline.

**Jogar:** https://hdbjogo.github.io/travessia/

- **Raças** (menu → Escolher raça, ou as setas ‹ › do menu): vira-lata caramelo, pretinho, siamês, persa, Maine Coon, sphynx, preto e branco, azul russo, tricolor, rajado cinza, bengal e branquinho (um olho de cada cor). Todos desenhados por código em `cats.js`; os filhotes saem de raças sorteadas.
- **Fases:** cada fase tem mais trânsito, mais rápido e mais filhotes (2 a 6). Duas avenidas de 5 faixas (carros, táxis, vans, caminhões, ônibus, motos, bicicletas e carrinhos de sorvete) com um canteiro no meio.
- **7 vidas**, como todo gato. Se for atropelado (fica tonto, nada de sangue), volta para o começo ou para o canteiro, se já tinha chegado nele. A cada 3 fases ganha uma vida de volta.
- **Pontos:** 10 por linha avançada, 50 por peixinho na rua, bônus de rapidez ao chegar do outro lado, 100 por filhote em casa e 50 × fase ao completar.
- **Poças** no canteiro: gato não pisa na água.
- **Controles:** toque para pular para frente, deslize para os lados ou para trás (ou ligue "Setas na tela" nas opções). Teclado: setas ou WASD, espaço pula, Esc/P pausa. Controle de videogame: direcional ou analógico, A pula, B volta, Start pausa; nos menus, o direcional anda entre os botões. Durante a animação do resgate, tocar ou apertar A acelera.
- Sons sintetizados (miau, buzina, pulo), vibração opcional, recorde salvo no aparelho.

Arquivos: `index.html` (visual e janelas), `game.js` (jogo, trânsito, resgate, controles, sons), `cats.js` (raças e desenho dos gatos), `sw.js` (offline; mude `CACHE` ao publicar mudanças), `manifest.webmanifest` + ícones (`icon.svg` é a fonte; PNGs gerados com `rsvg-convert`).

Para testar sem jogar: `index.html?demo=jogo`, `?demo=resgate&r=4` (segundos de animação), `?demo=batida`, `?demo=racas`, `?demo=fim`.
