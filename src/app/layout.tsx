import type { Metadata } from 'next';
import { Caveat, Courier_Prime, Source_Serif_4, Space_Grotesk } from 'next/font/google';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import { getLanguage, getMessages } from '@/shared/i18n/server';
import './globals.css';

const typewriter = Courier_Prime({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-courier-prime' });
const grotesk = Space_Grotesk({ weight: ['500', '700'], subsets: ['latin'], variable: '--font-space-grotesk' });
const serif = Source_Serif_4({ subsets: ['latin'], variable: '--font-source-serif' });
const hand = Caveat({ weight: ['600', '700'], subsets: ['latin'], variable: '--font-caveat' });

export async function generateMetadata(): Promise<Metadata> {
  const t = await getMessages();
  return { title: t.meta.title, description: t.meta.description };
}

// Applied before paint so a dark preference does not flash the light theme.
const themeScript = `try{if(localStorage.getItem('kasten.theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}`;

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await getLanguage();
  return (
    <html
      lang={language}
      className={`${typewriter.variable} ${grotesk.variable} ${serif.variable} ${hand.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <I18nProvider language={language}>{children}</I18nProvider>
      </body>
    </html>
  );
}
