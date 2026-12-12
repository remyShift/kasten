import { getMessages } from '@/shared/i18n/server';

export async function OnThisDayCard({ title, href }: { title: string; href: string }) {
  const t = await getMessages();
  return (
    <section className="card relative px-5.5 py-5">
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
      <div className="eyebrow">{t.desk.onThisDay}</div>
      <div className="mt-2.5 font-grotesk text-24 font-bold">{title}</div>
      <p className="mt-3.5 text-15 leading-normal">{t.desk.onThisDayText}</p>
      <a href={href} className="mt-3 inline-block text-14 text-accent-text">
        {t.desk.open}
      </a>
    </section>
  );
}
