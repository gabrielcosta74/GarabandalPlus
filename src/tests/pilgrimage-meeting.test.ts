import { describe, expect, it } from 'vitest';
import { readMeetingPoint } from '../lib/pilgrimage-meeting';

describe('ponto de encontro escrito à mão', () => {
  it.each([
    ['Aeroporto de Roma Fiumicino — Leonardo da Vinci, às 10:00', 5, 'Aeroporto de Roma Fiumicino — Leonardo da Vinci', '10:00', null],
    ['Rome Fiumicino Airport — Leonardo da Vinci, at 10:00', 5, 'Rome Fiumicino Airport — Leonardo da Vinci', '10:00', null],
    ['Aeroporto de Split, 17 de abril de 2027', 17, 'Aeroporto de Split', null, null],
    ['Split Airport, 17 April 2027', 17, 'Split Airport', null, null],
    ['<p>Aeroporto de Lisboa, zona das chegadas, ás 09:00 no dia 11 de outubro de 2027</p>', 11, 'Aeroporto de Lisboa, zona das chegadas', '09:00', null],
    ['<p>Lisbon Airport, arrivals area, at 09:00 on 11 October 2027</p>', 11, 'Lisbon Airport, arrivals area', '09:00', null],
    ['<p>Paris, 16 horas do dia 24 de outubro de 2027. Saída para os aeroportos de Paris</p>', 24, 'Paris', '16:00', 'Saída para os aeroportos de Paris'],
    ['<p>Paris, 4.00 pm on 24 October 2027. Departure for Paris airports</p>', 24, 'Paris', '16:00', 'Departure for Paris airports'],
    ['Aeroporto de Lisboa, 1 de maio, 05:00 da manhã', 1, 'Aeroporto de Lisboa', '05:00', null],
    ['Lisboa, 4 de maio, 23:00 horas', 4, 'Lisboa', '23:00', null],
    ['Inicio da Peregrinação: \nPonto de encontro do Aeroporto de Lisboa, 20 de novembro, às 09:00h', 20, 'Ponto de encontro do Aeroporto de Lisboa', '09:00', null],
    ['Start of the Pilgrimage: \nMeeting point at Lisbon Airport, 20 November at 9.00 am', 20, 'Meeting point at Lisbon Airport', '09:00', null],
    ['Fim da Peregrinação: \nHotel Lisboa, 27 de novembro; 11:00 h.\nTransfer gratuito até ao aeroporto de Lisboa', 27, 'Hotel Lisboa', '11:00', 'Transfer gratuito até ao aeroporto de Lisboa'],
    ['São Paulo - 10h30', 1, 'São Paulo', '10:30', null],
    ['Monte S. Michel', 1, 'Monte S. Michel', null, null],
    ['Lisboa, 3:00 da tarde', 1, 'Lisboa', '15:00', null],
  ])('%s', (text, day, place, time, note) => {
    expect(readMeetingPoint(text, day)).toEqual({ place, time, note });
  });

  it('na dúvida deixa o texto como está', () => {
    expect(readMeetingPoint('Lisboa às 09:00 ou Porto às 12:00', 1)).toEqual({ place: 'Lisboa às 09:00 ou Porto às 12:00', time: null, note: null });
    expect(readMeetingPoint('Hotel Lisboa, 28 de novembro', 27)?.place).toBe('Hotel Lisboa, 28 de novembro');
    expect(readMeetingPoint('<p></p>', 1)).toBeNull();
    expect(readMeetingPoint(null)).toBeNull();
  });
});
