"use client";
import type { ReactNode } from "react";
import {
  FormWords,
  Figure,
  Group,
  Line,
  Picture,
  price,
  Switch,
  When,
  useEditing,
} from "./fields";
import { ROOMS, slugify } from "./draft";
import type { SeatUse } from "../order";
import s from "./site.module.css";

const STATES = [
  { value: "open", label: "Abertas", note: "Qualquer pessoa pode inscrever-se" },
  { value: "waitlist", label: "Lista de espera", note: "Só deixam o contacto" },
  { value: "closed", label: "Encerradas", note: "A página fica, sem inscrições" },
  { value: "draft", label: "Rascunho", note: "Só a equipa vê a página" },
];
const nights = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export function Essentials({
  use,
  onGuests,
}: {
  use?: SeatUse;
  onGuests: () => void;
}) {
  const { lang, form, base, set } = useEditing();
  const words = (
    <>
      <FormWords
        label="Título"
        pt="title"
        en="title_en"
        example="Peregrinação a Garabandal, outubro de 2027"
      />
      {lang === "pt" && (
        <Line
          label="Endereço da página"
          before="/peregrinacoes/"
          value={form.slug}
          onChange={(value) =>
            // Spaces and accents turn into what an address can hold.
            set("slug", slugify(value) + (/\S[\s-]$/.test(value) ? "-" : ""))
          }
          hint={
            base.form.slug !== form.slug && base.form.status !== "draft" ? (
              <b>
                Ao guardar, os links já partilhados com o endereço antigo deixam
                de abrir.
              </b>
            ) : undefined
          }
        />
      )}
      <FormWords
        label="Percurso numa linha"
        pt="itinerary_summary"
        en="itinerary_summary_en"
        example="Lisboa, Fátima, Garabandal, Bilbau"
      />
    </>
  );
  const about = (
    <FormWords
      label="Descrição"
      pt="description"
      en="description_en"
      kind="rich"
      rows={7}
      example="O que torna esta viagem especial?"
      hint="Selecione uma palavra para a pôr a negrito, em lista ou com link."
    />
  );
  if (lang === "en")
    return (
      <>
        <Group title="Apresentação">
          {words}
          {about}
        </Group>
        <Group title="Capa em inglês">
          <Picture
            label="Capa em inglês"
            folder="covers"
            shape="poster"
            value={form.cover_image_en}
            onChange={(url) => set("cover_image_en", url)}
            hint="Só é precisa se a capa tiver texto. Sem ela, aparece a portuguesa."
          />
        </Group>
      </>
    );

  const length =
    form.start_date && form.end_date
      ? nights(form.start_date, form.end_date)
      : -1;
  const left = use && (form.total_vacancies || 0) - use.registered - use.outside;
  return (
    <>
      <fieldset className={s.choices}>
        <legend>Inscrições</legend>
        {STATES.map(({ value, label, note }) => (
          <label key={value}>
            <input
              type="radio"
              name="estado"
              checked={form.status === value}
              onChange={() => set("status", value)}
            />
            <b>{label}</b>
            <small>{note}</small>
          </label>
        ))}
      </fieldset>
      <Group title="Apresentação">
        <div className={s.intro}>
          <Picture
            label="Capa"
            folder="covers"
            shape="poster"
            empty="Escolher capa"
            value={form.cover_image}
            onChange={(url) => set("cover_image", url)}
          />
          <div className={s.fields}>{words}</div>
        </div>
        {about}
      </Group>
      <Group title="Datas">
        <div className={s.columns}>
          <When
            label="Partida"
            value={form.start_date}
            onChange={(value) => set("start_date", value)}
          />
          <When
            label="Regresso"
            value={form.end_date}
            min={form.start_date}
            onChange={(value) => set("end_date", value)}
            hint={
              length < 0
                ? form.start_date && form.end_date
                  ? "O regresso é antes da partida."
                  : undefined
                : `${length + 1} ${length ? "dias" : "dia"}, ${length} ${length === 1 ? "noite" : "noites"}`
            }
          />
          <When
            label="Último dia de inscrição"
            value={form.registration_deadline}
            onChange={(value) => set("registration_deadline", value)}
          />
        </div>
      </Group>
      <Group title="Lugares">
        <div className={s.columns}>
          <Figure
            whole
            label="Ao todo"
            value={form.total_vacancies}
            onChange={(value) => set("total_vacancies", value)}
          />
          {use && left !== undefined && (
            <>
              <p className={s.result}>
                <b>{use.registered + use.outside}</b> ocupados
                <span>
                  {use.registered} inscritos e{" "}
                  <button type="button" onClick={onGuests}>
                    {use.outside} sem inscrição
                  </button>
                </span>
              </p>
              <p className={s.result}>
                <b>{Math.max(0, left)}</b> {left === 1 ? "livre" : "livres"}
                {left < 0 && (
                  <span>{left === -1 ? "Há 1 pessoa" : `Há ${-left} pessoas`} a mais</span>
                )}
              </p>
            </>
          )}
        </div>
      </Group>
    </>
  );
}

const BEDS = {
  single: ["Individual", "1 pessoa"],
  double: ["Duplo", "2 pessoas"],
  triple: ["Triplo", "3 pessoas"],
  quadruple: ["Quádruplo", "4 pessoas ou família"],
} as const;

export function Prices() {
  const { lang, form, set } = useEditing();
  const each = (form.base_price || 0) + (form.deposit_value || 0);
  return (
    <>
      {lang === "pt" && (
        <>
          <Group title="Valor por pessoa">
            <div className={s.sum}>
              <Figure
                label="Peregrinação"
                unit="€"
                value={form.base_price}
                onChange={(value) => set("base_price", value)}
              />
              <span aria-hidden>+</span>
              <Figure
                label="Taxa de inscrição"
                unit="€"
                value={form.deposit_value}
                onChange={(value) => set("deposit_value", value)}
              />
              <span aria-hidden>=</span>
              <p className={s.result}>
                <b>{price(each)}</b>
                <span>em quarto duplo</span>
              </p>
            </div>
          </Group>
          <Group
            title="Quartos"
            note="Quanto cada pessoa paga a mais em cada tipo de quarto."
          >
            <ul className={s.rooms}>
              {ROOMS.map((room) => (
                <li key={room}>
                  <div>
                    <b>{BEDS[room][0]}</b>
                    <small>{BEDS[room][1]}</small>
                  </div>
                  <Figure
                    bare
                    label={`Suplemento do quarto ${BEDS[room][0].toLowerCase()}`}
                    unit="€"
                    example="0"
                    value={form[room]}
                    onChange={(value) => set(room, value)}
                  />
                  <span>{price(each + (form[room] || 0))}</span>
                </li>
              ))}
            </ul>
          </Group>
        </>
      )}
      <Group title="O que inclui">
        <div className={s.columns}>
          <FormWords
            label="Incluído"
            pt="included_items"
            en="included_items_en"
            kind="list"
            rows={7}
            example={"Hotel\nRefeições\nGuia"}
            hint="Uma coisa por linha."
          />
          <FormWords
            label="Não incluído"
            pt="not_included_items"
            en="not_included_items_en"
            kind="list"
            rows={7}
            example={"Voos\nSeguro"}
            hint="Uma coisa por linha."
          />
        </div>
      </Group>
      <Group title="Condições">
        <FormWords
          label="Plano de pagamento"
          pt="payment_plan_text"
          en="payment_plan_text_en"
          kind="rich"
          example="Pode pagar em até 10 vezes, sem juros."
        />
        <FormWords
          label="Cancelamento"
          pt="cancellation_policy_text"
          en="cancellation_policy_text_en"
          kind="rich"
          example="O que acontece se a pessoa desistir?"
        />
      </Group>
    </>
  );
}

export function Travel() {
  const { lang, form, draft, set } = useEditing();
  const pt = lang === "pt";
  const only = (children: ReactNode) => (pt ? children : null);
  return (
    <>
      <p className={s.lead}>
        Isto aparece na página e também no voucher de quem está inscrito.
      </p>
      <Group title="Hotel">
        {only(
          <Line
            label="Categoria"
            value={form.accommodation_rating}
            onChange={(value) => set("accommodation_rating", value)}
            example="Hotéis de 4 estrelas"
          />,
        )}
        <FormWords
          label="Sobre o hotel"
          pt="accommodation_description"
          en="accommodation_description_en"
          kind="rich"
          rows={3}
        />
      </Group>
      <Group title="Transporte">
        {only(
          <Line
            label="Tipo"
            value={form.transport_type}
            onChange={(value) => set("transport_type", value)}
            example="Autocarro de turismo"
          />,
        )}
        <FormWords
          label="Sobre o transporte"
          pt="transport_description"
          en="transport_description_en"
          kind="rich"
          rows={3}
        />
      </Group>
      <Group title="Encontro e regresso">
        <div className={s.columns}>
          <FormWords
            label="Onde e quando começa"
            pt="meeting_point_text"
            en="meeting_point_text_en"
            kind="rich"
            rows={3}
            example="Aeroporto de Lisboa, dia 11 às 09:00"
          />
          <FormWords
            label="Onde e quando acaba"
            pt="meeting_end_text"
            en="meeting_end_text_en"
            kind="rich"
            rows={3}
            example="Bilbau, dia 24 às 16:00"
          />
        </div>
      </Group>
      <Group
        title="Voos"
        note={
          draft.byCountry && pt
            ? "Portugal e Brasil voam com a agência; os outros países tratam do seu voo. Os valores são só informativos e nunca somam ao total da inscrição."
            : undefined
        }
      >
        {only(
          draft.byCountry ? (
            <div className={s.columns}>
              <Figure
                label="Estimativa, Brasil"
                unit="€"
                example="A confirmar"
                value={form.BR}
                onChange={(value) => set("BR", value)}
              />
              <Figure
                label="Estimativa, Portugal"
                unit="€"
                example="A confirmar"
                value={form.PT}
                onChange={(value) => set("PT", value)}
              />
            </div>
          ) : (
            <Figure
              label="Voo de grupo, a partir de"
              unit="€"
              value={form.flight_price_from}
              onChange={(value) => set("flight_price_from", value || null)}
              hint="Com um valor aqui, a página mostra a opção de voo de grupo."
            />
          ),
        )}
        <FormWords
          label={draft.byCountry ? "Voo com a agência" : "Voo de grupo"}
          pt="group_flight_details"
          en="group_flight_details_en"
          kind="rich"
          rows={3}
          example="Ida: TP123, Lisboa para Roma, 08:00"
        />
        <FormWords
          label="Voo próprio"
          pt="flight_info_text"
          en="flight_info_text_en"
          kind="rich"
          rows={3}
          example="A que horas devem chegar e a que aeroporto?"
        />
      </Group>
      {only(
        <Group title="Dados para os hotéis">
          <Switch
            label="Pedir os documentos de quem viaja"
            note="Abre o formulário de check-in. As respostas ficam em Viajantes."
            checked={form.checkin_form_enabled}
            onChange={(value) => set("checkin_form_enabled", value)}
          />
        </Group>,
      )}
    </>
  );
}
