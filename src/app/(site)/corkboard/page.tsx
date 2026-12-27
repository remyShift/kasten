import { CorkboardHome } from '@/features/corkboard/CorkboardPage';
import { isIndexReady } from '@/vault-index/index-service';

export default function Page() {
  if (!isIndexReady()) return null;
  return <CorkboardHome />;
}
