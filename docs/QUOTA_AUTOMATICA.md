# Renovação automática da quota

O membro paga a quota com cartão e o cartão fica guardado na Reduniq. A quota seguinte sai
desse cartão todos os anos, até a pessoa cancelar. Quem paga por PIX, MB WAY ou Multibanco paga só uma vez.

## Ao pagar

Decisão do Gabriel (2027-01-01): só anual, e o cartão em destaque. A ordem é igual em todos os países:
cartão (já escolhido), PIX, MB WAY, Apple Pay (só em aparelhos Apple) e Multibanco. Pagar com cartão
liga sempre a renovação: não há interruptor. O valor, o dia e «Cancelas quando quiseres» ficam à vista antes de
pagar, e depois no regresso, no email e na página da quota. Com outro método paga-se só esta quota.

## Calendário

A quota acaba a 31 de janeiro (`membros.proxima_quota`).

| Quando | O que acontece |
| --- | --- |
| Pagamento com cartão | O cartão fica guardado. Email «started». Nada fica marcado na Reduniq. |
| 31 de dezembro | 15 dias antes: a cobrança é marcada na Reduniq. Email «notice» com dia e valor. |
| 15 de janeiro | A Reduniq cobra. A quota é lançada como qualquer outra, com recibo e FR da série Q. |
| 17 de janeiro | Sem pagamento e com recusa visível na Reduniq: desliga, apaga o cartão, email «failed». |

Se o dia 15 já passou e a quota ainda está válida (site parado, por exemplo), a cobrança fica para 3 dias
depois do aviso. Se a quota já acabou, não se cobra de surpresa: desliga e avisa.

## Regras que protegem o dinheiro

- Antes de marcar, a base de dados confirma que a pessoa é membro e que a quota ainda acaba no mesmo dia.
  Há no máximo uma cobrança viva por membro e uma paga por ano.
- Pagou de outra forma (PIX, MB WAY, dinheiro lançado no admin): a cobrança marcada é cancelada na Reduniq
  e a renovação continua no ano seguinte.
- Se as duas entrarem na mesma, ficam ambas registadas e o admin recebe um aviso para devolver uma.
- Um pedido à Reduniq sem resposta fica em `review` e nunca é repetido. O admin é avisado.
- Uma recusa não é repetida. A pessoa continua membro até ao fim da quota que pagou.
- Um cartão que também paga um donativo mensal ou prestações não é apagado.
- Os lembretes de renovação não são enviados a quem tem a renovação automática ligada.

## Limites

- Só se guarda um cartão pagando com ele. Quem já pagou este ano só pode ligar quando abrir a renovação,
  a 1 de dezembro. Trocar de cartão também paga já a próxima quota.
- MB WAY, PIX, Multibanco e Apple Pay não se podem guardar.
- Membros fundadores não pagam quota e não veem a opção.

## Onde está

- Motor: `src/lib/reduniq/quota-autopay.ts`; datas: `src/lib/quota-autopay-dates.ts`.
- Partilhado com donativos e prestações: `src/lib/reduniq/saved-card.ts`.
- Site: `src/app/api/membership/autopay/route.ts`, `src/components/membership/quota/QuotaAutopay.tsx`.
- App: campo opcional `annual` em `/api/mobile/quota-checkout` (GET, POST) e `DELETE`. A app ainda não o usa.
- Admin: separador «Quota» da ficha do membro, com botão para desligar.
- Cron: o `reduniq-reconcile` que já existe. Não há cron novo.
- Testes: `src/tests/quota-autopay.test.ts`, `quota-autopay-route.test.ts`, `mobile-quota-checkout.test.ts`.

## Ligar e desligar

Ligada a todos por decisão do Gabriel (2027-01-01), sem piloto: `QUOTA_AUTOPAY_ENABLED=1` no serviço
`GarabandalPlus` do Railway. Sem essa variável, `QUOTA_AUTOPAY_PILOT_USERS` liga-a só aos ids indicados.

Esvaziar as variáveis impede novas adesões, mas as já ligadas continuam a ser cobradas e podem ser canceladas.
Para parar uma, usar a ficha do membro. Nesse caso, rever os textos públicos em `MembershipLanding.tsx`,
`faq-content.ts`, `src/i18n/locales/` e `src/app/en/become-member/page.tsx`.

Por confirmar com um caso real: a primeira adesão de ponta a ponta (pagamento, cartão guardado, fatura, email)
e a primeira cobrança automática, a 15 de janeiro de 2028.
