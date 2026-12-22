'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Corkboard } from './Corkboard';
import type { CorkboardView } from './corkboard-data';

/** The corkboard over Next's router, which the server page cannot hand it (ADR 0042). */
export function SiteCorkboard({ view }: { view: CorkboardView }) {
  const router = useRouter();
  return <Corkboard view={view} Link={Link} open={router.push} />;
}
