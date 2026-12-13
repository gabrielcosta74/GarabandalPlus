import s from "./dashboard.module.css";

// Shared 24-unit grid. Filled areas use the same ink as the outlines.
const shade = { fill: "currentColor", fillOpacity: 0.16 };
const church = (
  <>
    <path
      {...shade}
      d="M7.5 21V10L12 6.7l4.5 3.3v11ZM3 21v-6.5l4.5-2.7V21zm18 0v-6.5l-4.5-2.7V21z"
    />
    <path d="M12 2v4.7M10 4h4M10.3 21v-4a1.7 1.7 0 0 1 3.4 0v4M2 21h20" />
    <circle cx="12" cy="11.5" r="1" />
  </>
);
const members = (
  <>
    <path
      {...shade}
      d="M2.5 19.3c0-3.1 2.8-5.3 6.7-5.3s6.7 2.2 6.7 5.3c0 .9-1 1.2-1.9 1.2H4.4c-1 0-1.9-.3-1.9-1.2Z"
    />
    <circle {...shade} cx="9.2" cy="7.5" r="3.9" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 6.7M17.9 14.3c2.4.8 3.6 2.6 3.6 4.8" />
  </>
);
const parcel = (
  <>
    <path {...shade} d="m3 7 9-4.5L21 7v10l-9 4.5L3 17Z" />
    <path d="m3 7 9 4.5L21 7M12 11.5v10M7.5 4.8l9 4.5v3.4" />
  </>
);
const heart = (
  <>
    <path
      {...shade}
      d="M20.2 5.7C17.9 3.3 14.4 3.6 12 6 9.6 3.6 6.1 3.3 3.8 5.7c-4.3 4.6.1 10.1 8.2 15 8.1-4.9 12.5-10.4 8.2-15Z"
    />
    <path d="M12 9v7M9.3 11.6h5.4" />
  </>
);
const wallet = (
  <>
    <path d="M3 9V7a2 2 0 0 1 1.5-2l11-2.5c1-.2 1.5.4 1.5 1.3V7" />
    <rect {...shade} x="3" y="7" width="17.5" height="13.5" rx="2.5" />
    <path fill="white" d="M21 11.5h-4a2.25 2.25 0 0 0 0 4.5h4Z" />
    <path d="M17 13.75h.2" />
  </>
);
const pending = (
  <>
    <path
      {...shade}
      d="M16 4.5h1.5A2.5 2.5 0 0 1 20 7v12a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 19V7a2.5 2.5 0 0 1 2.5-2.5H8"
    />
    <rect x="8" y="2.5" width="8" height="4" rx="1.5" />
    <path d="m8.6 13.6 2.2 2.2 4.9-5" />
  </>
);
const symbols: Record<string, React.ReactNode> = {
  booking: church,
  pilgrimages: church,
  member: members,
  quotas: members,
  order: parcel,
  store: parcel,
  donation: heart,
  donations: heart,
  balance: wallet,
  pending,
};
export function ActivityIcon({ kind }: { kind: string }) {
  return (
    <span className={s.icon} data-kind={kind} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {symbols[kind] || pending}
      </svg>
    </span>
  );
}
