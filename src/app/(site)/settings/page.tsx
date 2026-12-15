import { SettingsPage } from '@/features/settings/SettingsPage';
import { settingsTabOf } from '@/features/settings/settings-places';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tab } = await searchParams;
  return <SettingsPage tab={settingsTabOf(tab)} />;
}
