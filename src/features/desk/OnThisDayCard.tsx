import type { SharedMessages } from '@/shared/i18n/shared-messages';

export function OnThisDayCard({ title, href, messages }: { title: string; href: string; messages: SharedMessages }) {
  return (
    <section className="card relative flex flex-wrap items-baseline gap-x-5 gap-y-2 py-5 pr-16 pl-5.5">
      <svg
        aria-hidden="true"
        width="22"
        height="48"
        viewBox="0 0 22 48"
        className="absolute -top-3.5 right-6 stroke-metal-edge"
        fill="none"
        strokeWidth="2"
      >
        <path d="M6 14V36a5 5 0 0010 0V8a3.5 3.5 0 00-7 0v26" />
      </svg>
      <div className="eyebrow">{messages.desk.onThisDay}</div>
      <div className="font-grotesk text-24 font-bold">{title}</div>
      <p className="text-15 leading-normal">{messages.desk.onThisDayText}</p>
      <a href={href} className="text-14 text-accent-text">
        {messages.desk.open}
      </a>
    </section>
  );
}
