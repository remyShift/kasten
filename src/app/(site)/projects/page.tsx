import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { isIndexReady } from '@/vault-index/index-service';

export default function Page() {
  if (!isIndexReady()) return null;
  return <ProjectsPage />;
}
