# Prestações automáticas no cartão

Estado em 2026-12-29: **ligado a todos**, sem piloto. Testado com a Reduniq simulada; ainda sem nenhuma cobrança automática real. Sem as variáveis abaixo ninguém novo pode aderir, e os pagamentos normais ficam iguais.

## Ligar e desligar
| Variável no Railway | Efeito |
|---|---|
| `BOOKING_AUTOPAY_PILOT_BOOKINGS=<id>,<id>` | Só essas inscrições podem guardar cartão |
| `BOOKING_AUTOPAY_ENABLED=1` | Todas podem |

Tirar as variáveis impede novas adesões, mas não para quem já aderiu: esses desligam-se no painel da inscrição.

## O que a pessoa vê
1. Em «Como queres pagar?», a primeira linha é «Adicionar cartão». Por baixo marca «Guardar cartão» e vê as datas e os valores das outras prestações, já com a taxa de 2,4 %. Vem sempre desmarcado: é essa marca que autoriza as cobranças.
2. Paga a prestação de agora na Reduniq, que guarda o cartão.
3. A página passa a mostrar o cartão (marca, últimos 4 algarismos, validade), a próxima cobrança e quantas faltam. Pode trocar o cartão, pagar já ou desligar. Ao pagar já, o cartão guardado é a primeira opção da lista e não é preciso escrevê-lo outra vez.
4. Trocar de cartão com tudo em dia é pagar já a prestação seguinte com o cartão novo: a Reduniq só guarda um cartão ao fazer um pagamento.
5. Depois da última prestação, para sozinho e o cartão é apagado.

Só cartão: a Reduniq não permite guardar MB WAY, PIX nem Multibanco.

## Como cobrar
Segue o motor dos donativos mensais (`src/lib/reduniq/monthly-donations.ts`), com uma diferença: as datas e os valores vêm do plano da inscrição, não de um mês fixo.

1. **Começar.** `checkout` recebe `autopay: true` com `reduniq_card`. Abre a Reduniq na solução 117 com `tokenizeCard`, e guarda o consentimento (versão do texto e hora). Se a página do cartão não abrir, não se usa a lista geral: ali podia pagar-se com um método que não fica guardado.
2. **Marcar uma de cada vez.** Com o pagamento confirmado, marca-se só a prestação seguinte. A outra só se marca depois de essa estar paga.
3. **Valor.** O que falta dessa prestação, nunca mais do que falta na inscrição, mais a taxa (`calculatePilgrimageReduniqCharge`). Volta a calcular-se sempre que entra um pagamento.
4. **Registar.** Cada cobrança confirmada cria um `pilgrimage_payments` normal (`reduniq_card`) pelo mesmo caminho de hoje: soma ao que está pago, emite a fatura e entra na contabilidade.
5. **Parar.** Sem nada em falta: cancelar o que estiver marcado, apagar o cartão na Reduniq, estado `finished`, email «Está tudo pago».

## Casos que têm de estar certos
| Caso | O que acontece |
|---|---|
| Paga à mão antes da data (qualquer método) | Cancela-se a cobrança marcada. Só depois de a Reduniq confirmar se marca a seguinte. Se não confirmar, fica «Por rever» |
| Envia comprovativo de transferência perto da data | A cobrança é cancelada enquanto o comprovativo está em análise |
| Cartão recusado | Sem novas tentativas. Email com ligação para trocar o cartão ou pagar de outra forma; a página mostra «O cartão foi recusado» |
| A Reduniq não responde ao marcar | «Por rever» no admin. Nunca repetir o pedido |
| Cartão caduca antes da última prestação | Aviso na página e por email, antes de falhar |
| O admin muda o plano, o preço ou regista um pagamento | O mesmo que um pagamento à mão: cancelar e voltar a marcar |
| Inscrição cancelada ou desistência | Cancela a cobrança e apaga o cartão, antes de tratar do reembolso |
| Desligar | «Desligado» só depois de a Reduniq confirmar; até lá, «a desligar» |
| Dinheiro recebido depois de desligar | Fica sempre registado e aparece no admin |

## Base de dados
Tabelas próprias, só para o servidor, no molde de `20261216150000_donation_subscriptions.sql`:
- `booking_autopay`: inscrição (uma ativa por inscrição), estado (`pending`, `active`, `past_due`, `stopped`, `finished`; «a desligar» é `stop_requested_at` preenchido), referência do cartão, marca, últimos 4, validade, consentimento, idioma. Fica guardada mesmo que a inscrição seja eliminada.
- `booking_autopay_charges`: prestação, valor base, taxa, data, estado, identificadores da Reduniq, `pilgrimage_payments.id`. Índice único: uma só cobrança em aberto por plano, mesmo com dois pedidos ao mesmo tempo.

A Reduniq não devolve a referência do pagamento no `getResult`, só os dados privados que lhe enviámos (visto em 106 pagamentos reais, 2026-12-29), e uma cobrança marcada não aceita dados privados. Por isso essas cobranças reconhecem-se pela pesquisa por referência, que é exata (`findPaid`). Se a Reduniq der uma cobrança como concluída e não aparecer nem o dinheiro nem a recusa, avisa-se o admin e não se diz nada à pessoa.

O número do cartão nunca passa por nós. Por confirmar no piloto: se a Reduniq deixa cobrar logo um cartão guardado sem nova confirmação no banco, e se devolve a marca e a validade. Sem elas, o ecrã mostra só «Cartão •••• 1234».

## Onde está
- Contas do plano, iguais no ecrã e no servidor: `src/lib/booking-autopay-plan.ts`.
- Motor: `src/lib/reduniq/booking-autopay.ts`. Testes: `src/tests/booking-autopay.test.ts`.
- Pedidos da pessoa: `POST /api/booking/autopay` (`change_card`, `pay_now`, `stop`). Avisos da Reduniq: `/api/booking/autopay/notify`. Admin: `POST /api/admin/bookings/autopay`.
- O cron `reduniq-reconcile` confirma cobranças sem aviso, marca as que faltam e termina o que ficou a meio.
- «Pagar já» cancela a cobrança marcada e usa o pagamento com cartão guardado da Reduniq (`doPaymentToken`). Sem resposta, fica «a confirmar» e não se repete.
- Uma prestação já vencida só é cobrada 3 dias depois de marcada, com aviso por email.
- Ecrã: `src/components/booking/Autopay.tsx`.

## Emails (PT-BR e inglês)
Ligado, com as datas · aviso 3 dias antes · pago, com a fatura · recusado · desligado · tudo pago. Quem tem isto ligado deixa de receber os lembretes de prestação (`cron/pilgrimage-payment-reminders`).

## Admin
Na inscrição: estado, cartão, próxima cobrança e desligar. As «Por rever» chegam também como notificação.

## O que falta
Ligado a todos em 2026-12-29, sem piloto, por decisão do Gabriel (`BOOKING_AUTOPAY_ENABLED=1` no serviço GarabandalPlus). Para deixar de aceitar adesões novas basta esvaziar essa variável; quem já ligou continua a ser cobrado.

Falta seguir a primeira adesão real do princípio ao fim: cartão guardado, cobrança marcada, dinheiro lançado na inscrição e fatura.

**Risco principal:** ainda não há uma segunda cobrança automática confirmada na Reduniq. Os donativos mensais dão a primeira prova a partir de 2027-01-27.
