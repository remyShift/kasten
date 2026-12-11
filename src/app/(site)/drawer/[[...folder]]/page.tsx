import { DrawerPage } from '@/features/drawer/DrawerPage';

export default async function Page({ params }: { params: Promise<{ folder?: string[] }> }) {
  const { folder } = await params;
  return <DrawerPage segments={folder} />;
}
