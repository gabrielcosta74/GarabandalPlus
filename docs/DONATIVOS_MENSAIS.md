# Donativos mensais

Estado em 2026-12-27: em produção, mas desligado (`NEXT_PUBLIC_DONATION_MONTHLY_ENABLED` não existe no Railway). Falta o piloto com um cartão real: nunca houve uma segunda cobrança automática confirmada.

O que já se provou: a 2026-12-02, com o Rezar+, a Reduniq guardou o cartão, aceitou marcar a cobrança seguinte e aceitou cancelá-la. A tentativa de piloto de 2026-12-19 não falhou: foi cancelada pela pessoa na página da Reduniq (`00600000`).

## Onde se vê no site
Tudo depende da mesma variável:
- `/donations`: «Doar todos os meses» no topo, secção «Ajude todos os meses» e duas perguntas nas dúvidas.
- Janela de donativo: «Uma vez» ou «Todos os meses».
- `/donations?donate=1&frequency=monthly` abre a janela já em «Todos os meses» (para emails e redes).

## Como funciona
1. A pessoa escolhe «Todos os meses» e paga o primeiro mês com cartão na Reduniq, que guarda o cartão.
2. Marcamos na Reduniq **uma** cobrança: a do mês seguinte. Só depois de confirmada se marca outra.
3. Cada cobrança confirmada cria um donativo normal em `donations`: conta para a meta, emite fatura FACT.pt e entra na contabilidade.
4. Todos os emails levam uma ligação assinada para `/donations/mensal`, onde se vê, muda o valor, troca o cartão (depois de uma falha) ou cancela, sem conta. Quem perdeu o email pede outra ligação nessa página.
5. Cartão recusado: um email com ligação para usar outro cartão. Não há novas tentativas. Ao fim de 30 dias sem pagamento, encerra.

Só cartão. O manual v7.11 (`createPaymentToken`) não permite guardar MB WAY, PIX nem Multibanco; para esses, a fase seguinte é um lembrete mensal por email.

## Onde está
| O quê | Ficheiro |
|---|---|
| Motor (começar, marcar, confirmar, cancelar) | `src/lib/reduniq/monthly-donations.ts` |
| Tabelas e funções | `supabase/migrations/20261216150000_*` e `20261216151000_*` (já em produção) |
| Endereços | `src/app/api/donations/monthly/` (`manage`, `link`, `notify`, `return`) |
| Página da pessoa | `src/components/donations/monthly/` |
| Admin | `/admin/doacoes`, separador «Mensais»: estado, cartão, próxima cobrança e, em «Ver histórico», cada cobrança com a fatura. Em «Todos os donativos» há o filtro «Frequência» |
| Confirmação depois de pagar | `src/components/donations/thanks/` (a mesma para o donativo único e o mensal) |
| Emails | `renderDonationMonthlyEmail` em `src/lib/email/donations-store.ts`; ver com `npx tsx scripts/email-contact-sheet.ts <pasta>` |
| Verificação periódica | dentro do cron `reduniq-reconcile` |
| Testes | `src/tests/monthly-donations.test.ts` |

Usa `verifiedCharge` e `billingQuote` de `src/lib/reduniq/rezar-plus.ts`: têm de ser publicados juntos.

## Regras que não se podem partir
- Só uma cobrança em aberto por donativo mensal (índice único na base de dados).
- Se a Reduniq não responder ao marcar, fica «Por rever» no admin. Nunca repetir o pedido.
- Só se diz «cancelado» depois de a Reduniq confirmar. Até lá: «cancelamento pedido», e o cron insiste.
- Dinheiro recebido fica sempre registado, mesmo depois de cancelado.

## Piloto
1. `DONATION_MONTHLY_TEST_DAYS=2` no `.env` local, com o servidor de desenvolvimento ligado.
2. Abrir `/donations` no localhost, carregar em «Doar», escolher 1 € e «Todos os meses», pagar com um cartão próprio. **É dinheiro real e emite fatura real.**
3. Confirmar: página «Deus lhe pague», email, donativo no admin e próxima cobrança marcada.
4. Dois dias depois, abrir a ligação do email no mesmo computador: deve aparecer o segundo donativo.
5. Cancelar nessa página e confirmar no backoffice da Reduniq que nada ficou marcado.

## Abrir ao público
1. Piloto concluído.
2. No Railway: `DONATION_MONTHLY_LINK_SECRET` (valor longo e aleatório) e `NEXT_PUBLIC_DONATION_MONTHLY_ENABLED=1`, com novo build.
3. Confirmar que `APP_URL` é `https://apostoladodegarabandal.com` (é para lá que a Reduniq envia os avisos).

## Valores por moeda
Os botões de valor estão em `src/components/donations/page/money.ts`, escolhidos à mão para euros, reais e dólares. A pessoa escolhe na moeda dela, mas a cobrança, o registo e a fatura são sempre em euros, e o valor em euros aparece antes de pagar. Para ver no localhost: `/donations?currency=BRL`, `USD` ou `EUR` (fica guardado no navegador).
