import { RegistersPage } from '@/features/registers/RegistersPage';
import { isIndexReady } from '@/vault-index/index-service';

export default function Page() {
  if (!isIndexReady()) return null;
  return <RegistersPage />;
}
