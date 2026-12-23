# Plano: pastas da contabilidade, 2027 e débitos do banco

Estado: **aprovado pelo Gabriel** (23 de dezembro de 2026), com as três recomendações da secção 7.
Maquete: `docs/maquete-contabilidade-pastas.html` (dados inventados).

Números lidos em produção a 23/12/2026, só com SELECT. O código comparado é igual ao de `origin/upgrade/next15-safe` (commit `5ab29eb`). O admin não abriu por sessão expirada: a moldura foi medida a 375 px, e o interior das páginas foi avaliado pelo código.

## 1. O que está mal hoje

| Tema | O que encontrei |
|---|---|
| Pastas | 1 pasta-mãe e 22 subpastas, todas vindas da importação de 11/11. Nenhuma tem ano. 6 têm menos de 6 ficheiros. |
| Ficheiros | 336. Os 291 em pastas não estão ligados a nenhum movimento. Os 45 ligados a movimentos não têm pasta. |
| Avisos | Todos os 336 aparecem em «Por ligar» ou em «Sem pasta». Quando tudo é aviso, nada se destaca. |
| Aviso impossível | O banco na app começa a 7/8/2026. Pelo menos 76 ficheiros têm no nome um mês de janeiro a julho de 2026: não têm movimento a que se ligar. |
| Contabilista | Não vê nenhum dos 291. Só vê ficheiros ligados a movimentos, mês a mês. |
| Despesas sem documento | 69 (ago 8, set 20, out 20, nov 20, dez 1). Em 15, a nota diz que existe documento digital, provavelmente já numa pasta. |
| Repetidos | 5 pares com o mesmo nome, 4 deles também com o mesmo tamanho. A rever à mão. |

Ecrã:

- **Telemóvel (medido a 375 px):** o cabeçalho ocupa três linhas, «Fecho» fica fora do ecrã e os botões têm 32 a 36 px (o recomendado é 44).
- **Pasta aberta no telemóvel (pelo código):** a lista das 22 pastas aparece antes dos ficheiros e ocupa até 352 px. O botão «Ligar» tem 28 px.
- **Cores:** âmbar é a cor das pastas e também dos avisos; noutros separadores o aviso é laranja. Verde é «completo» e também «dinheiro a entrar».
- **Leitura:** o cinzento claro das descrições tem contraste 2,6 (o mínimo recomendado é 4,5).
- **Ajuda escondida:** as explicações estão num «i» de 20 px, difícil de acertar com o dedo.

## 2. Estrutura proposta

Ano → 8 áreas, iguais todos os anos. O mês não é pasta: aparece como título dentro da área.

```
Documentos
├── 2026
│   ├── Viagens e peregrinações      123   (Hotéis e restaurantes 98 · Aéreo 16 · Transportes 9)
│   ├── Casa de S. Mamés              21
│   ├── Software e comunicações       45   (Vodafone 12 · Railway 10 · Resend 10 · Supabase 7 · Webnode 3 · GoFact 2 · Mobbin 1)
│   ├── Pessoas                       28   (Recibos verdes 13 · Seguro de trabalho 9 · Vencimentos 6)
│   ├── Contabilidade e impostos      40   (Contabilidade 20 · Retenção IRS 11 · IVA 6 · Segurança Social 3)
│   ├── Banco e pagamentos            21   (Reduniq)
│   ├── Compras e outros               1
│   └── Doações e devoluções          12   (Leilões 9 · Notas de crédito 3)
└── 2027
    └── as mesmas 8 áreas, vazias, criadas sozinhas
```

A soma dá os 291 ficheiros de hoje. Os 45 sem pasta entram depois na área da categoria do movimento.

- As 22 pastas não se perdem: passam a subpastas da área certa, com o nome limpo («FT-AÉREO» → «Aéreo»). Os ficheiros não são copiados nem apagados.
- Em 2027 não se criam subpastas por fornecedor. O fornecedor procura-se.
- Um ficheiro anexado a um movimento vai sozinho para a área da categoria. A pessoa pode mudá-lo.

## 3. O que acontece em 2027

**Hoje:** os meses aparecem sozinhos quando chega o primeiro movimento. As pastas são só manuais: a 1 de janeiro não nasce nenhuma pasta de 2027, e os documentos novos ficariam misturados com os de 2026.

**Regra proposta:**

1. **Criação:** o ano e as 8 áreas nascem sozinhos na primeira leitura do banco do ano, ou no primeiro ficheiro desse ano. Repetir não duplica.
2. **Nomes:** `2027` e as 8 áreas são fixos. Subpastas são livres.
3. **Ano do documento:** é o ano em que foi **pago**, tal como o mês e o ZIP da contabilista já funcionam. Se a fatura for de outro ano, mostra-se «fatura de 2026».
4. **Pago em dois anos:** o ficheiro existe uma vez e aparece nos dois. Hoje o ZIP só o inclui num dos meses; é preciso corrigir.
5. **Viagem de 2027 paga em 2026:** fica em 2026. Já há 3 ficheiros assim.
6. **Sem movimento** (jan–jul 2026): usa-se a data do documento, com o estado cinzento «Só arquivo».
7. **Ano fechado:** quando todos os meses estiverem fechados, o ano fica só para ver e descarregar. Reabre-se com motivo, como os meses.

### Riscos com data

| Quando | Risco | Onde |
|---|---|---|
| **1 jan 2027** | A emissão de faturas está presa às séries 2026D, 2026Q e 2026L. O que a FACT.pt faz com a série de 2026 em janeiro não foi verificado. | `src/lib/factpt/config.ts`, `types.ts`, `processor.ts`, `source-snapshots.ts`, `src/lib/ledger/split.ts:83`, texto em `DonationInvoiceField.tsx`; 4 restrições em `factpt_documents` e `factpt_clients` |
| **1 jan 2027** | Um movimento só aceita uma FR do seu próprio ano. Uma FR 2026D para dinheiro entrado em janeiro é recusada; dinheiro de 31/12 com FR de janeiro também. | `src/lib/ledger/invoice-safety.ts:30` e função `ledger_approve_movement` |
| Cerca de abril 2027 | O código lê todos os movimentos de uma vez. Há 596 e entram cerca de 125 por mês. Se o Supabase estiver limitado a 1000 linhas (valor habitual, por confirmar), saldos e contagens ficam errados sem aviso. | `api/admin/contabilidade/movimentos/route.ts`, `files.ts` |

Os dois primeiros são de faturação e devem ser tratados à parte, **antes de 31 de dezembro**.

## 4. Débitos do banco

O movimento é `COMISS. EXTRATO NET24`: **um só**, 21 de dezembro, 1,00 €. O sistema conhece «COMISSAO» e «COMIS», mas não «COMISS». Por isso sugeriu «Outra despesa», que pede documento, e foi aprovado assim.

Já existem três categorias que não pedem documento, com 81 débitos tratados desde agosto:

| Categoria | Quantos | Total | Maior | Descrições |
|---|---|---|---|---|
| Comissão bancária | 26 | 205,82 € | 30,00 € | COM SERV ESTR, SOLUCAO E.MPRESARIO, COMISSAO EMISSAO OPE |
| Comissão Reduniq / TPA | 28 | 23,21 € | 3,53 € | COMISS.TPA, COMIS P.SERV e outras |
| Imposto do selo | 27 | 8,27 € | 1,20 € | I.SELO, I.S. COM. MAN., IMP SELO OPE, IMP.SELO |

Nenhum outro débito do banco está hoje preso. No teste da regra atual falhariam também «ANUIDADE CARTAO», «JUROS DEVEDORES» e «DESP. MANUTENCAO», se aparecerem.

**Regra proposta:**

1. Só conta como débito do banco se o texto **começar** por uma expressão conhecida (comissão de extrato, manutenção, anuidade, juros, imposto do selo).
2. Compras com cartão, débitos diretos e transferências nunca entram, mesmo que tenham «comissão» no nome.
3. Acima de 50 €, ou com texto parecido mas desconhecido, fica azul: «Parece um débito do banco. Confirma?»
4. Os reconhecidos ficam num grupo próprio, cinzento, «Débitos do banco · não precisa de documento», com total no Fecho.
5. «Não é do banco? Corrigir» reabre o movimento e volta a pedir documento.

Não haverá um botão geral «não precisa de documento»: esconderia despesas reais.

**A confirmar com a contabilista:** se o extrato chega como comprovativo, ou se quer o documento de comissões do banco. O mesmo para a Reduniq, porque há 21 documentos dela na pasta e a app diz que não são precisos.

## 5. Ecrã

**Telemóvel:** ano no topo; cartão com o que falta; 8 áreas em lista; quatro separadores fixos em baixo; botões de 44 px; «Juntar documento» sempre à mão. Cada ficheiro tem um só estado, e as outras ações ficam no menu «⋯».

**Computador:** as mesmas peças, com as áreas em grelha e os últimos documentos em tabela. A árvore lateral desaparece.

| Cor | Significa |
|---|---|
| Laranja | Falta algo, está à sua espera |
| Azul | O sistema tem um palpite, confirme |
| Verde | Completo |
| Cinzento | Informação, nada para fazer |
| Vermelho | Erro, ou botão que apaga |

As pastas passam a cinzento. O dinheiro a entrar distingue-se pelo «+» e deixa de ser verde. Há sempre uma palavra junto da cor.

## 6. Fases

Cada fase publica-se sozinha, por esta ordem.

**1. Débitos do banco.** Sem migração.
Ficheiros: `classify.ts`, `categories.ts`, `month-close-rules.ts`, `PorTratarTab.tsx`, `MovementRow.tsx`, `MovementDrawer.tsx`, `FechoTab.tsx`, `ReaderView.tsx`.
Risco: apanhar uma despesa real. Testes: todas as descrições reais dos 82 débitos, e compras, débitos diretos e transferências que não podem entrar.

**2. Anos e áreas.** Uma migração que só acrescenta: `year` e `area` em `ledger_folders`, função que cria o ano sem duplicar, e arrumação das 22 pastas.
Ficheiros: `files.ts`, `files-rules.ts`, `document-store.ts`, `mail-invoices.ts`, `document-archive.ts`, rotas `pastas`, `ficheiros`, `movimentos/[id]/documentos`, `documentos/zip` e o cron `contabilidade-sync`.
Riscos: a base recusa mexer em ficheiros de meses fechados (hoje há zero fechados, por isso convém fazer isto antes do primeiro fecho). Antes de aplicar: cópia da tabela das pastas e lista «de → para» para aprovar.
Testes: 291 ficheiros antes e depois; criar 2027 duas vezes; passagem de 31/12 para 1/1; ficheiro pago em dois anos; leitura acima de 1000 linhas.

**3. Ecrã novo.** Sem migração.
Ficheiros: `FilesBrowser.tsx` (917 linhas, a dividir), `DocumentosTab.tsx`, `ContabilidadeView.tsx`, `MonthControls.tsx`, `ui.tsx`, `theme.ts`, `ledger.css`.
Risco: as cores são partilhadas com os outros separadores. Testes: 375, 768 e 1280 px, teclado, contraste, dados de demonstração.

**4. Pastas para a contabilista.** Só se a decisão 2 for «sim». Sem migração prevista.
Ficheiros: `readers.ts`, `files-http.ts`, `ReaderView.tsx`, rotas `pastas`, `ficheiros` e `documentos/[docId]`.
Risco: privacidade. Testes: lê, mas todas as escritas são recusadas.

**5. Ligar o arquivo antigo.** Sugestões por fornecedor e mês, sempre com confirmação. Sem envio de documentos para fora.
Ficheiros: `files.ts`, `ExistingFilePicker.tsx`, `FilesBrowser.tsx`.

**Não se toca** na correção de hoje: `taken-payments.ts`, `finish-confirmed.ts`, `invoice-assessment.ts` e a migração `20261223200000_ledger_used_payment_by_invoice.sql`. Os testes `ledger-taken-payments`, `ledger-finish-confirmed` e `ledger-invoice-assessment` têm de passar em todas as fases. Nenhuma fase emite faturas, envia emails ou mexe em pagamentos.

## 7. Decisões do Gabriel

1. **Um documento fica no ano em que foi pago ou no ano da fatura?** Recomendo o ano em que foi pago. Confirmar com a contabilista antes da fase 2.
2. **A contabilista pode ver todas as pastas, só para leitura?** Recomendo que sim. Inclui «Pessoas», com recibos de vencimento e Segurança Social.
3. **O aspeto da maquete está aprovado?** Recomendo que sim, para começar pelas fases 1 e 2.
