import type { Metadata } from 'next';
import { Caveat, Courier_Prime, Source_Serif_4, Space_Grotesk } from 'next/font/google';
import { fr } from '@/shared/i18n/fr';
import './globals.css';

const typewriter = Courier_Prime({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-typewriter' });
const grotesk = Space_Grotesk({ weight: ['500', '700'], subsets: ['latin'], variable: '--font-grotesk' });
const serif = Source_Serif_4({ subsets: ['latin'], variable: '--font-serif' });
const hand = Caveat({ weight: ['600', '700'], subsets: ['latin'], variable: '--font-hand' });

export const metadata: Metadata = {
  title: fr.meta.title,
  description: fr.meta.description,
};

// Applied before paint so a dark preference does not flash the light theme.
const themeScript = `try{if(localStorage.getItem('tiroir.theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${typewriter.variable} ${grotesk.variable} ${serif.variable} ${hand.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
