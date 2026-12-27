import { DeskPage } from '@/features/desk/DeskPage';
import { isIndexReady } from '@/vault-index/index-service';

export default function Page() {
  if (!isIndexReady()) return null;
  return <DeskPage />;
}
