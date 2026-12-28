import styles from './admin-loading.module.css';

export function AdminSpinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className="size-full motion-safe:animate-spin motion-safe:[animation-duration:1.6s]">
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="20" cy="20" r="17" vectorEffect="non-scaling-stroke" opacity="0.13" />
        <circle cx="20" cy="20" r="17" vectorEffect="non-scaling-stroke" strokeLinecap="round"
          pathLength="100" className={styles.arc} />
      </g>
    </svg>
  );
}

/** `fill` takes the space of its parent instead of the whole screen. */
export default function AdminLoading({ fill = false }: { fill?: boolean }) {
  return (
    <div role="status" className={`grid ${fill ? 'h-full' : 'min-h-dvh'} place-items-center bg-white [font-family:var(--font-admin-sans)]`}>
      <span className="size-9 text-brand motion-reduce:hidden"><AdminSpinner /></span>
      <span className="text-[15px] text-muted motion-safe:sr-only">A carregar o painel…</span>
    </div>
  );
}
