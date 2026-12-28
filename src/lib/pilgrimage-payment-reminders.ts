import { daysBetweenUtc } from './pilgrimage-payment-deadlines';
import {
  normalizeString,
  resolveOutstandingPaymentObligation,
  type ReminderBooking,
} from './pilgrimage-payment-obligation';
import { buildBookingAccessUrl as buildLocalizedBookingAccessUrl } from './booking-email-access';

export {
  countDepositEligiblePilgrims,
  parsePaymentPlan,
  resolveOutstandingPaymentObligation,
  type OutstandingPaymentObligation,
  type ReminderBooking,
} from './pilgrimage-payment-obligation';

export type ReminderStageKind =
  | 'upcoming_3d'
  | 'upcoming_1d'
  | 'upcoming_7d'
  | 'upcoming_2d'
  | 'due_today'
  | 'overdue_2d'
  | 'overdue_5d'
  | 'overdue_3d'
  | 'overdue_10d';

export type ReminderNotificationType =
  | 'pilgrimage_deposit_reminder_3d'
  | 'pilgrimage_deposit_reminder_1d'
  | 'pilgrimage_deposit_due_today'
  | 'pilgrimage_deposit_overdue_2d'
  | 'pilgrimage_deposit_overdue_5d'
  | 'pilgrimage_payment_reminder_7d'
  | 'pilgrimage_payment_reminder_2d'
  | 'pilgrimage_payment_due_today'
  | 'pilgrimage_payment_overdue_3d'
  | 'pilgrimage_payment_overdue_10d';

export type ReminderStage = {
  kind: ReminderStageKind;
  notificationType: ReminderNotificationType;
  diffDays: number;
};

export type ReminderCandidate = {
  bookingId: string;
  userId?: string | null;
  email: string;
  recipientName: string;
  pilgrimageName: string;
  bookingUrl: string;
  obligationKey: string;
  obligationLabel: string;
  dueDate: string;
  expectedAmount: number;
  remainingAmount: number;
  totalAmount: number;
  paidAmount: number;
  totalRemaining: number;
  stage: ReminderStage;
};

export type ReminderPlanEntry = {
  kind: ReminderStageKind;
  notificationType: ReminderNotificationType;
  diffDays: number;
  scheduledFor: string;
  isPast: boolean;
  isToday: boolean;
  isFuture: boolean;
};

export type ReminderPlan = Omit<ReminderCandidate, 'stage'> & {
  reminderKind: 'deposit' | 'installment';
  currentStage: ReminderStage | null;
  timeline: ReminderPlanEntry[];
};

const DEPOSIT_REMINDER_STAGES: ReminderStage[] = [
  { kind: 'upcoming_3d', notificationType: 'pilgrimage_deposit_reminder_3d', diffDays: 3 },
  { kind: 'upcoming_1d', notificationType: 'pilgrimage_deposit_reminder_1d', diffDays: 1 },
  { kind: 'due_today', notificationType: 'pilgrimage_deposit_due_today', diffDays: 0 },
  { kind: 'overdue_2d', notificationType: 'pilgrimage_deposit_overdue_2d', diffDays: -2 },
  { kind: 'overdue_5d', notificationType: 'pilgrimage_deposit_overdue_5d', diffDays: -5 },
];

const INSTALLMENT_REMINDER_STAGES: ReminderStage[] = [
  { kind: 'upcoming_7d', notificationType: 'pilgrimage_payment_reminder_7d', diffDays: 7 },
  { kind: 'upcoming_2d', notificationType: 'pilgrimage_payment_reminder_2d', diffDays: 2 },
  { kind: 'due_today', notificationType: 'pilgrimage_payment_due_today', diffDays: 0 },
  { kind: 'overdue_3d', notificationType: 'pilgrimage_payment_overdue_3d', diffDays: -3 },
  { kind: 'overdue_10d', notificationType: 'pilgrimage_payment_overdue_10d', diffDays: -10 },
];

const addDays = (value: string, days: number) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString();
};

export const buildBookingAccessUrl = (appUrl: string, bookingId: string, viewToken?: string | null) => {
  return buildLocalizedBookingAccessUrl(appUrl, bookingId, viewToken, 'pt');
};

const getReminderStage = (diffDays: number, stages: ReminderStage[]) =>
  stages.find((stage) => stage.diffDays === diffDays) || null;

const getReminderStagesForObligation = (obligationKey: string) =>
  obligationKey === 'deposit' ? DEPOSIT_REMINDER_STAGES : INSTALLMENT_REMINDER_STAGES;

const getReminderKind = (obligationKey: string): 'deposit' | 'installment' =>
  obligationKey === 'deposit' ? 'deposit' : 'installment';

const resolveReminderBase = (
  booking: ReminderBooking,
  options: {
    email?: string | null;
    recipientName?: string | null;
    appUrl: string;
    now?: Date;
  },
) => {
  const obligation = resolveOutstandingPaymentObligation(booking, { now: options.now });
  if (!obligation) return null;

  const email = normalizeString(options.email);
  if (!email) return null;

  const recipientName =
    normalizeString(options.recipientName) ||
    normalizeString(booking.pilgrims?.[0]?.full_name) ||
    'Peregrino';

  return {
    ...obligation,
    email,
    recipientName,
    bookingUrl: buildLocalizedBookingAccessUrl(
      options.appUrl,
      booking.id,
      booking.view_token,
      /\[locale:en\]/i.test(normalizeString(booking.notes)) ? 'en' : 'pt',
    ),
  };
};

export const buildReminderReference = (
  bookingId: string,
  obligationKey: string,
  notificationType: ReminderNotificationType,
  dueDate: string,
) => [
  bookingId,
  obligationKey,
  notificationType,
  dueDate.slice(0, 10),
].join(':');

export const buildReminderTimeline = (
  obligationKey: string,
  dueDate: string,
  now: Date = new Date(),
): ReminderPlanEntry[] => {
  const stages = getReminderStagesForObligation(obligationKey);

  return stages
    .map((stage) => {
      const scheduledFor = addDays(dueDate, -stage.diffDays);
      if (!scheduledFor) return null;

      const scheduledDate = new Date(scheduledFor);
      if (Number.isNaN(scheduledDate.getTime())) return null;

      const diff = daysBetweenUtc(now, scheduledDate);

      return {
        kind: stage.kind,
        notificationType: stage.notificationType,
        diffDays: stage.diffDays,
        scheduledFor,
        isPast: diff < 0,
        isToday: diff === 0,
        isFuture: diff > 0,
      };
    })
    .filter((entry): entry is ReminderPlanEntry => Boolean(entry));
};

export const resolveReminderCandidate = (
  booking: ReminderBooking,
  options: {
    email?: string | null;
    recipientName?: string | null;
    appUrl: string;
    now?: Date;
  },
): ReminderCandidate | null => {
  const now = options.now || new Date();
  const base = resolveReminderBase(booking, options);
  if (!base) return null;

  const dueDate = new Date(base.dueDate);
  if (Number.isNaN(dueDate.getTime())) return null;

  const stage = getReminderStage(
    daysBetweenUtc(now, dueDate),
    getReminderStagesForObligation(base.obligationKey),
  );
  if (!stage) return null;

  return {
    ...base,
    stage,
  };
};

export const projectReminderPlan = (
  booking: ReminderBooking,
  options: {
    email?: string | null;
    recipientName?: string | null;
    appUrl: string;
    now?: Date;
  },
): ReminderPlan | null => {
  const now = options.now || new Date();
  const base = resolveReminderBase(booking, options);
  if (!base) return null;

  const dueDate = new Date(base.dueDate);
  if (Number.isNaN(dueDate.getTime())) return null;

  return {
    ...base,
    reminderKind: getReminderKind(base.obligationKey),
    currentStage: getReminderStage(
      daysBetweenUtc(now, dueDate),
      getReminderStagesForObligation(base.obligationKey),
    ),
    timeline: buildReminderTimeline(base.obligationKey, base.dueDate, now),
  };
};
