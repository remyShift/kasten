'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Corkboard } from './Corkboard';
import type { CorkboardView } from './corkboard-data';

export function SiteCorkboard({ view }: { view: CorkboardView }) {
  const router = useRouter();
  return <Corkboard view={view} Link={Link} open={router.push} />;
}
