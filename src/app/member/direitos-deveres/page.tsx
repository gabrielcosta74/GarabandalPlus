"use client";

import { useSiteLocale } from '../../../contexts/LocaleContext';
import Link from 'next/link';
import VIPLayout from '../../../components/member/VIPLayout';
import {
    ArrowLeft,
    Scale,
    ShieldCheck,
    ScrollText,
    CheckCircle2,
    AlertCircle,
    Gavel,
    Users
} from 'lucide-react';
import { useLocale } from '../../../contexts/LocaleContext';

export default function RightsAndDutiesPage() {
    const isSpanishUI = useSiteLocale().locale === 'es';
    const { locale } = useLocale();
    const isEn = locale === 'en';
    return (
        <VIPLayout>
            <div className="max-w-4xl mx-auto space-y-12 pb-20">
                {/* Header Section */}
                <div className="space-y-6">
                    <Link
                        href={isEn ? '/en/member' : '/member'}
                        className="inline-flex items-center text-sm font-bold text-slate-400 hover:text-white transition-colors gap-2"
                    >
                        <ArrowLeft className="w-4 h-4" /> {isSpanishUI ? "Volver al panel" : isEn ? 'Back to Dashboard' : 'Voltar ao Painel'}
                    </Link>

                    <div className="relative">
                        <div className="absolute -top-10 -left-10 w-32 h-32 bg-yellow-500/20 rounded-full blur-[60px] pointer-events-none" />
                        <h1 className="font-serif text-3xl md:text-5xl font-bold text-white mb-4 relative z-10">
                            {isSpanishUI ? "Derechos y deberes del Miembro" : isEn ? 'Member Rights and Duties' : 'Direitos e Deveres do Membro'}
                        </h1>
                        <p className="text-slate-400 text-lg max-w-2xl relative z-10 leading-relaxed">
                            {isSpanishUI ? "Como miembro de la Asociación de Apuestos de Garabandal, forma parte de una comunidad unida por la fe. Conoce aquí tus beneficios y compromisos." : isEn ? 'As a member of the Garabandal Apostolate Association, you are part of a community united by faith. Review your benefits and commitments here.' : 'Como membro da Associação do Apostolado de Garabandal, fazes parte de uma comunidade unida pela fé. Conhece aqui os teus benefícios e compromissos.'}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-12">
                    {/* SECTION: RIGHTS */}
                    <section className="relative group">
                        <div className="absolute inset-0 bg-gradient-to-b from-yellow-500/5 to-transparent opacity-50 rounded-3xl -m-4" />

                        <div className="flex items-center gap-4 mb-8 relative">
                            <div className="w-12 h-12 bg-yellow-500/10 rounded-xl flex items-center justify-center border border-yellow-500/20 text-yellow-500 shadow-lg shadow-yellow-900/10">
                                <ShieldCheck className="w-6 h-6" />
                            </div>
                            <h2 className="text-2xl font-serif font-bold text-white">
                                {isSpanishUI ? "Derechos de los Miembros Asociados" : isEn ? 'Rights of Associated Members' : 'Direitos dos Membros Associados'}
                            </h2>
                        </div>

                        <div className="grid gap-4 relative">
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Descuentos en la Tienda Online" : isEn ? 'Online Store Discounts' : 'Descontos na Loja Online'}
                                description={isSpanishUI ? "Disfrute de un descuento del 5% sobre libros, publicaciones y artículos religiosos de la tienda en línea de la Asociación de Apuestos de Garabandal, utilizando el código de descuento exclusivo de miembro." : isEn ? 'Enjoy a 5% discount on books, publications, and religious items in the Garabandal Apostolate Association online store using the exclusive member discount code.' : 'Usufruir de desconto de 5% sobre livros, publicações e artigos religiosos da loja online da Associação do Apostolado de Garabandal, utilizando o código de desconto exclusivo de membro.'}
                            />
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Descuentos en eventos" : isEn ? 'Event Discounts' : 'Descontos em Eventos'}
                                description={isSpanishUI ? "Disfrutar de un descuento del 5% del valor de entradas en los colóquios, Congresos y Conferencias organizadas directamente por la Asociación." : isEn ? 'Enjoy a 5% discount on tickets for colloquiums, congresses, and conferences organized directly by the Association.' : 'Usufruir de desconto de 5% do valor de entradas nos colóquios, Congressos e Conferências organizadas diretamente pela Associação.'}
                            />
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Ofertas de Misas anuales" : isEn ? 'Annual Mass Offerings' : 'Ofertas de Missas Anuais'}
                                description={isSpanishUI ? "Disfrutar de ofertas de Misas anuales celebradas con la intercesión de Nuestra Señora del Carmo de Garabandal, por las intenciones de los miembros Asociados y sus familiares." : isEn ? 'Benefit from annual Mass offerings celebrated through the intercession of Our Lady of Mount Carmel of Garabandal for the intentions of associated members and their families.' : 'Usufruir de ofertas de Missas anuais celebradas com a intercessão de Nossa Senhora do Carmo de Garabandal, pelas intenções dos membros Associados e seus familiares.'}
                            />
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Participación en la Asamblea General" : isEn ? 'Participation in the General Assembly' : 'Participação na Assembleia Geral'}
                                description={isSpanishUI ? "Participar y votar en la Asamblea General después de completar dos años completos como miembros asociados y pago de sus cuotas (si forman parte de los órganos sociales)." : isEn ? 'Participate and vote in the General Assembly after completing two full years as an associated member and paying the corresponding fees.' : 'Participar e votar na Assembleia Geral após concluírem dois anos completos como membros associados e pagamento das respetivas quotas (caso façam parte dos órgãos sociais).'}
                            />
                            <RightCard
                                icon={<Gavel className="w-5 h-5" />}
                                title={isSpanishUI ? "Eleger y Ser Eleito" : isEn ? 'Elect and Be Elected' : 'Eleger e Ser Eleito'}
                                description={isSpanishUI ? "Eleger y ser elegido para los órganos sociales de la Asociación, tras concluir dos años completos como miembros asociados y pago de cuotas." : isEn ? 'Elect and be elected to the Association governing bodies after completing two full years as an associated member and paying fees.' : 'Eleger e ser eleito para os órgãos sociais da Associação, após concluírem dois anos completos como membros associados e pagamento de quotas.'}
                            />
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Propor nuevos miembros" : isEn ? 'Propose New Members' : 'Propor Novos Membros'}
                                description={isSpanishUI ? "Proponer la admisión de nuevos miembros asociados a la dirección de la Asociación." : isEn ? 'Propose the admission of new associated members to the Association board.' : 'Propor a admissão de novos membros associados à direção da Associação.'}
                            />
                            <RightCard
                                icon={<Users className="w-5 h-5" />}
                                title={isSpanishUI ? "Estadía en la Casa de Acogida" : isEn ? 'Stay at the Hospitality House' : 'Estadia na Casa de Acolhimento'}
                                description={isSpanishUI ? "Puede disfrutar de la estancia en la casa de acogida de la Asociación de Apuestos de Garabandal, después de cumplir 3 años seguidos de pago de cuotas." : isEn ? 'Be able to stay at the Garabandal Apostolate Association hospitality house after completing 3 consecutive years of fee payments.' : 'Poder usufruir da estadia na \'casa de acolhimento\' da Associação do Apostolado de Garabandal, após cumprirem 3 anos seguidos de pagamento de quotas.'}
                            />
                        </div>
                    </section>

                    {/* SECTION: DUTIES */}
                    <section className="relative group pt-8 border-t border-white/5">
                        <div className="absolute inset-0 bg-gradient-to-b from-blue-500/5 to-transparent opacity-50 rounded-3xl -m-4 top-8" />

                        <div className="flex items-center gap-4 mb-8 relative">
                            <div className="w-12 h-12 bg-blue-500/10 rounded-xl flex items-center justify-center border border-blue-500/20 text-blue-400 shadow-lg shadow-blue-900/10">
                                <ScrollText className="w-6 h-6" />
                            </div>
                            <h2 className="text-2xl font-serif font-bold text-white">
                                {isSpanishUI ? "Deudar a los miembros asociados" : isEn ? 'Duties of Associated Members' : 'Deveres dos Membros Associados'}
                            </h2>
                        </div>

                        <div className="grid gap-4 relative">
                            <DutyCard
                                index="a"
                                text={isSpanishUI ? "Cumplir las obligaciones estatutarias y reglamentarias, así como las deliberaciones de los órganos sociales elegidos." : isEn ? 'Comply with statutory and regulatory obligations, as well as the resolutions of the elected governing bodies.' : 'Cumprir as obrigações estatutárias e regulamentares, bem como as deliberações dos órgãos sociais eleitos.'}
                            />
                            <DutyCard
                                index="b"
                                text={isSpanishUI ? "Ejercar las funciones en los órganos sociales, en caso de ser elegidos o designados para los mismos." : isEn ? 'Perform functions in the governing bodies if elected or appointed to them.' : 'Exercer as funções nos órgãos sociais, caso sejam eleitos ou designados para os mesmos.'}
                            />
                            <DutyCard
                                index="c"
                                text={isSpanishUI ? "Pagar la cuota anual establecida (25€) dentro del plazo (1 al 31 de enero). El no pago implica la pérdida automática del estatuto de miembro." : isEn ? 'Pay the established annual fee (€25) within the deadline (January 1 to 31). Non-payment implies automatic loss of member status.' : 'Pagar a quota anual estabelecida (25€) dentro do prazo (1 a 31 de janeiro). O não pagamento implica a perda automática do estatuto de membro.'}
                            />
                            <DutyCard
                                index="d"
                                text={isSpanishUI ? "Colaborar en las actividades definidas por la Asociación del Apostolado de Garabandal y contribuir para la realización de sus objetivos estatutarios." : isEn ? 'Collaborate in the activities defined by the Garabandal Apostolate Association and contribute to fulfilling its statutory objectives.' : 'Colaborar nas atividades definidas pela Associação do Apostolado de Garabandal e contribuir para a realização dos seus objetivos estatutários.'}
                            />
                            <DutyCard
                                index="e"
                                text={isSpanishUI ? "Contribuir siempre a la unión de la Asociación y de todos sus miembros. El incumplimiento de esta norma puede llevar a la exclusión del miembro." : isEn ? 'Always contribute to the unity of the Association and all its members. Failure to comply with this rule may lead to exclusion.' : 'Contribuir sempre para a união da Associação e de todos os seus membros. O não cumprimento desta norma pode levar à exclusão do membro.'}
                            />
                        </div>

                        {/* Note Box */}
                        <div className="mt-8 p-6 bg-red-900/10 border border-red-500/20 rounded-2xl flex gap-4 relative z-10">
                            <AlertCircle className="w-6 h-6 text-red-400 flex-shrink-0" />
                            <div>
                                <h4 className="font-bold text-red-200 mb-1">{isEn ? 'Important' : 'Importante'}</h4>
                                <p className="text-sm text-red-200/70 leading-relaxed">
                                    {isSpanishUI ? "El incumplimiento de los deberes, especialmente el pago de la cuota anual o la quiebra de unión entre los miembros, puede resultar en la pérdida de los derechos y la exclusión de la Asociación." : isEn ? 'Failure to meet duties, especially payment of the annual fee or breaking unity among members, may result in loss of rights and exclusion from the Association.' : 'O incumprimento dos deveres, especialmente o pagamento da quota anual ou a quebra de união entre os membros, pode resultar na perda dos direitos e exclusão da Associação.'}
                                </p>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </VIPLayout>
    );
}

function RightCard({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) {
    return (
        <div className="bg-slate-900/50 hover:bg-slate-800/80 border border-white/5 hover:border-yellow-500/20 p-6 rounded-2xl transition-all group/card">
            <div className="flex flex-col md:flex-row gap-4 md:items-start">
                <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-slate-400 group-hover/card:text-yellow-500 group-hover/card:bg-yellow-500/10 transition-colors flex-shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                    <h3 className="font-bold text-lg text-white mb-2 group-hover/card:text-yellow-100 transition-colors">{title}</h3>
                    <p className="text-slate-400 leading-relaxed text-sm md:text-base">
                        {description}
                    </p>
                </div>
            </div>
        </div>
    );
}

function DutyCard({ index, text }: { index: string, text: string }) {
    return (
        <div className="bg-slate-900/30 hover:bg-slate-800/50 border border-white/5 hover:border-blue-500/20 p-5 rounded-xl transition-all flex gap-4 items-start">
            <div className="w-8 h-8 rounded-lg bg-slate-800/50 flex items-center justify-center text-xs font-bold text-slate-500 uppercase flex-shrink-0 border border-white/5">
                {index})
            </div>
            <p className="text-slate-300 leading-relaxed text-sm md:text-base pt-1">
                {text}
            </p>
        </div>
    );
}
