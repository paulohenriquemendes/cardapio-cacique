# Cardápio Cacique · consulta estática

Versão independente para apresentar os dois cardápios do Restaurante Cacique. Inclui fotos ilustrativas identificadas, categorias, busca, detalhes e seleção local de itens. O cliente chama o garçom presencialmente: nenhum pedido ou chamado é enviado.

No carrinho, **Mostrar ao garçom** abre a comanda para conferência: mesa selecionada, quantidades, códigos, tamanhos, opções/adicionais, observações por item e da comanda, preços e total. **Voltar e editar** preserva a seleção. O garçom confere essa tela com o cliente e registra o pedido no sistema que o restaurante já utiliza; esta versão não envia pedidos nem integra esse sistema.

O cliente pode informar nome e mesa da comanda na revisão, ambos opcionais. A mesa pode ser omitida mesmo quando a página tem uma mesa selecionada. Esses campos servem à conferência presencial; não criam cadastro nem são enviados a um servidor. O nome fica apenas na memória da página, sem armazenamento no navegador ou recuperação de visitas anteriores, e é limpo ao esvaziar a seleção.

O site é exportado como HTML/CSS/JavaScript estático e continua na Cloudflare Pages. O acesso `/admin/` usa Supabase Auth para gerenciar preços, alergênicos, sugestões da casa e fotografias. Não há servidor Next.js, criação de pedidos nem segredos no site. O catálogo inicial vem de `database/catalog.json`; as publicações do painel são carregadas do Supabase sem republicar o site. O sistema completo permanece no repositório `cacique-novos-cardapios`.

## Painel e revisão da cozinha

Em `/admin/`, a aba **Cardápio e cozinha** permite buscar os 429 produtos dos dois cardápios, editar preços (incluindo opções e adicionais), disponibilidade, sugestões da casa e alergênicos. Os destaques são sugestões editoriais; não representam um ranking de vendas.

Use **Salvar rascunho** para preparar mudanças sem alterar o site. **Revisar e publicar** mostra as diferenças e exige confirmação antes de publicar. Cada alergênico pode estar identificado, a confirmar ou sem marcação. A remoção exige uma justificativa. A revisão completa só pode ser concluída quando não houver marcações a confirmar; as revisões parciais anteriores não foram tratadas como validação de toda a ficha. O histórico registra responsável, data, alterações e observação. Alterações simultâneas são detectadas: atualize e reabra a ficha antes de tentar novamente.

As tabelas `menu_public`, `menu_management` e `menu_history` separam dados publicados, rascunhos e histórico. Visitantes só podem ler os dados publicados. Os papéis autenticados `admin` e `photo_editor` gerenciam o painel; a função `save_menu_item` valida os valores e grava publicação e histórico na mesma transação. Não há sincronização automática com Google Docs, Planilhas ou o sistema completo.

O cardápio público inclui filtros por preço máximo, ordenação, ficha conferida e exclusão de marcações de alergênicos (identificadas ou a confirmar). Esses filtros não certificam ausência de ingredientes ou contato cruzado. No celular, há seletor de categorias e uma lista compacta opcional.

## Alergênicos

`database/allergens.json` é um recorte da planilha de revisão fornecida, vinculado ao UUID de cada produto de Refeições. O cruzamento usou código e nome, incluindo variantes de saladas; para bebidas sem código, usou apresentação e tipo. Os preços foram conferidos. `source` guarda os itens identificados nas fontes e `review` as demais marcações da proposta, ainda a confirmar. Nenhum registro do Café da Manhã é inferido a partir de Refeições. A atualização da planilha não republica os dados automaticamente.

## Administração de fotografias

Acesse `https://cardapio-cacique.pages.dev/admin/` com a credencial fornecida separadamente. Escolha Café da manhã ou Refeições, busque por nome/código, filtre a categoria e clique em **Enviar foto** ou **Trocar foto**. Selecione JPG, PNG ou WebP de até 20 MB, confira a prévia e clique em **Salvar fotografia**. O navegador reduz a dimensão máxima para 1600 px e converte para JPEG antes de enviar (limite de 5 MB no armazenamento).

O cliente carrega as fotos ao abrir o cardápio, ao voltar à janela e a cada 60 segundos enquanto a página estiver visível. Para conferir imediatamente uma troca, atualize o cardápio. **Voltar à imagem ilustrativa** desfaz a associação; o arquivo anterior permanece guardado. Arquivos antigos não são apagados automaticamente, permitindo recuperação e evitando remoção acidental. No futuro pode-se limpar arquivos sem associação para economizar armazenamento.

Os usuários com `app_metadata.role = photo_editor` ou `admin` gerenciam fotografias e as fichas deste cardápio. Esse acesso não altera produtos ou pedidos do sistema completo. As regras RLS protegem `product_photos`; o bucket `menu-photos` permite leitura pública e inserção autenticada para editores. Objetos existentes não podem ser sobrescritos por esse acesso. Cada troca cria uma URL nova, evitando cache de imagens antigas.

## Desenvolvimento

Node.js 22.12+ e npm. Execute `npm ci`, copie `.env.example` para `.env.local`, configure as três variáveis públicas e execute `npm run dev`; abra `http://localhost:3001`. Para gerar os arquivos estáticos, execute `npm run build`. A pasta `out/` é o site pronto para hospedagem. Nunca configure uma chave `service_role` ou `sb_secret_` nas variáveis públicas.

A migração em `supabase/migrations/20261018122642_photo_management.sql` cria a tabela, bucket e permissões sobre o banco do Cacique já existente, com os produtos e IDs cadastrados. Para outro projeto, importe antes o catálogo do sistema completo e depois execute esta migração no SQL Editor ou pelo fluxo de migrations do Supabase. Crie o usuário administrativo pelo dashboard/API de administração e atribua `app_metadata.role = photo_editor` por uma ferramenta de servidor. `NEXT_PUBLIC_PHOTO_ADMIN_EMAIL` define o e-mail associado ao apelido `admin`; a senha não fica no código.

## Cloudflare Pages gratuito

Projeto criado: `cardapio-cacique`, endereço `https://cardapio-cacique.pages.dev`. O workflow `.github/workflows/deploy.yml` publica pelo GitHub Actions a cada push na branch `main`, mantendo o projeto Pages existente. Também pode ser executado manualmente na aba **Actions → Publicar cardápio na Cloudflare → Run workflow**.

O fluxo instala as dependências pelo lockfile, compila com Node.js 24, verifica TypeScript, identifica o commit em `/deployment.json`, publica `out/` com Wrangler e verifica o commit e as rotas principais em produção. Se a compilação falhar, a publicação não é executada e a versão anterior continua online. Confira o resultado e os logs na aba **Actions** do repositório.

Variáveis do repositório (**Settings → Secrets and variables → Actions → Variables**): `CLOUDFLARE_ACCOUNT_ID`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (chave pública/publishable) e `NEXT_PUBLIC_PHOTO_ADMIN_EMAIL`. A credencial de publicação deve estar apenas no secret `CLOUDFLARE_API_TOKEN`, com permissão **Account → Cloudflare Pages → Edit** para a conta do Cacique. Nunca coloque esse token no código, em uma variável `NEXT_PUBLIC_` ou na pasta `public/`.

Também é possível publicar `out/` por `npx wrangler pages deploy out --project-name cardapio-cacique`. Projetos criados por upload direto precisam de CI próprio para automação, pois não podem ser convertidos para integração Git.

## GitHub Pages gratuito

Segunda hospedagem: `https://paulohenriquemendes.github.io/cardapio-cacique/`. O mesmo repositório público alimenta as duas hospedagens. O workflow `.github/workflows/github-pages.yml` gera uma exportação própria com `NEXT_PUBLIC_BASE_PATH=/cardapio-cacique` e publica a cada push na `main`. Em **Settings → Pages**, a origem deve ser **GitHub Actions**. Também é possível executar o workflow manualmente pela aba Actions.

As imagens locais, o manifesto e a navegação usam o prefixo do GitHub Pages; o build da Cloudflare continua sem prefixo. Não publique o mesmo `out/` nos dois destinos. Para testar o build secundário localmente, defina `NEXT_PUBLIC_BASE_PATH=/cardapio-cacique` antes de `npm run build`; remova a variável para gerar o build da Cloudflare. Os jobs usam as mesmas variáveis públicas do Supabase. A publicação no GitHub Pages usa o token temporário do próprio GitHub Actions, sem uma nova chave persistente.

Fotos enviadas pelo administrador ficam no Supabase e aparecem nos dois sites. As hospedagens não substituem um backup das fotos e não há troca automática entre os endereços em caso de indisponibilidade. Para manter um único QR Code ao trocar de provedor, conecte futuramente um domínio próprio.

## Atualizações

Para fotografias, preços, alergênicos, disponibilidade e sugestões, use `/admin/` na Cloudflare ou `/cardapio-cacique/admin/` no GitHub Pages: nenhum commit ou deploy é necessário. Os clientes atualizam ao abrir, retornar à janela e a cada 60 segundos enquanto a página estiver visível. Para nomes, descrições, categorias ou estrutura de opções, atualize o catálogo e mantenha a base de gestão compatível; os preços publicados no banco têm prioridade sobre o JSON. Alterações de código são publicadas por push na `main`, nos dois destinos, em workflows independentes.

As fotografias e atualizações do painel dependem da disponibilidade e dos limites do Supabase. Se o serviço estiver indisponível na abertura, a consulta usa o catálogo e ilustrações locais; os valores mais recentes do painel podem não estar disponíveis. Projetos gratuitos podem ser pausados por inatividade; a reativação é feita pelo dashboard Supabase.

As migrações `20261128064449_menu_editor_review.sql` e `20261128105931_menu_editor_argument_validation.sql` criam o fluxo de gestão e validação. A base existente foi inicializada com os 429 produtos e marcações atuais. Em um novo ambiente, inicialize `menu_public` com os UUIDs e o resultado de `initialPayload` para cada produto e `menu_management` com uma cópia desses payloads, usando acesso de servidor. Não sobreponha publicações existentes ao inicializar.

## Verificação

`npm run build` verifica TypeScript e a exportação estática. `node scripts/check-photos.mjs` verifica Auth, upload, leitura pública, RLS, MIME, proteção de preços e restrição de garçom. Esse teste exige credenciais em `.local/photo-admin.json`, as credenciais de teste da equipe do sistema completo e a associação temporária do café 903 feita pelo painel. Após testar, restaure a ilustração pelo próprio painel. `.local/` e `.env.local` são ignorados pelo Git.

`node scripts/check-menu-manager.mjs` verifica leitura pública, bloqueio de edição anônima, validação de valores, rascunho isolado, concorrência, publicação e histórico. Requer `.env.local` e `.local/photo-admin.json`. Salva um rascunho técnico e publica os valores originais, preservando os valores públicos; esses testes ficam identificados no histórico.

## Rotas

`/`, `/cafe-da-manha/`, `/refeicoes/` e as rotas de mesa 01–20 (`/mesa/12/refeicoes/`, por exemplo) são geradas como HTML. Links desconhecidos retornam 404.
