export type PhotoAccount = { id: string; email: string | null; photo: string };
export type PhotoBooking = {
  user_id: string | null;
  pilgrims: { id: string; email: string | null }[] | null;
};

const clean = (email?: string | null) => (email || "").trim().toLowerCase();
export const photoUrl = (value: unknown) =>
  typeof value === "string" && /^https:\/\//.test(value) ? value : null;

/**
 * An account's photo belongs to one person: the one registered with the same
 * email. Whoever registers a relative does not lend them their face.
 */
export function matchPhotos(bookings: PhotoBooking[], accounts: PhotoAccount[]) {
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const photos: Record<string, string> = {};
  for (const booking of bookings) {
    const account = booking.user_id ? byId.get(booking.user_id) : undefined;
    if (!account || !clean(account.email)) continue;
    const person = (booking.pilgrims || []).find(
      (pilgrim) => clean(pilgrim.email) === clean(account.email),
    );
    if (person) photos[person.id] = account.photo;
  }
  return photos;
}
