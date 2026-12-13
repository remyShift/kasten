import { RegistersPage } from '@/features/registers/RegistersPage';
import { isIndexReady } from '@/vault-index/index-service';

export default function Page() {
  if (!isIndexReady()) return null; // the layout shows why in its place (ADR 0023)
  return <RegistersPage />;
}
