import useSWR from 'swr';
import { getCivilDateTimestamp, todayCivilTimestamp } from '../../lib/utils';

export type Trip = {
    id: string;
    paid_amount: number;
    total_amount: number;
    status: string;
    created_at: string;
    pilgrimage: { title: string; slug: string; start_date: string; end_date: string; cover_image: string | null };
};

export const amountLeft = (trip: Trip) => Math.max(0, (Number(trip.total_amount) || 0) - Math.max(0, Number(trip.paid_amount) || 0));
export const isCancelledTrip = (trip: Trip) => /^cancell?ed$/i.test(trip.status || '');
export const tripStart = (trip: Trip) => getCivilDateTimestamp(trip.pilgrimage.start_date);
export const tripHref = (trip: { id: string }, isEn: boolean) => (isEn ? `/en/pilgrimages/registration/${trip.id}` : `/peregrinacoes/inscricao/${trip.id}`);

/** As viagens por fazer, da mais próxima para a mais distante. */
export function upcomingTrips(trips: Trip[]) {
    const today = todayCivilTimestamp();
    return trips.filter((trip) => tripStart(trip) >= today && !isCancelledTrip(trip)).sort((a, b) => tripStart(a) - tripStart(b));
}

const fetchTrips = async () => {
    const response = await fetch('/api/booking', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error(`/api/booking: ${response.status}`);
    const payload = await response.json();
    const bookings: (Omit<Trip, 'pilgrimage'> & { pilgrimage: Trip['pilgrimage'] | null })[] = Array.isArray(payload?.bookings) ? payload.bookings : [];
    return bookings.filter((booking): booking is Trip => Boolean(booking?.pilgrimage?.start_date && booking.pilgrimage.end_date));
};

export const useTrips = (userId?: string) => useSWR(userId ? ['my-bookings', userId] : null, fetchTrips);
