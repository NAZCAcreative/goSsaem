import { PlantStages } from '@/components/campus/PlantStages';

export const metadata = { title: 'Plant stages' };

/** Every stage of the plant in a student's room, from the first sprout to the full-grown tree. `now` marks the stage the reader's own plant has reached. */
export default async function PlantPage({ searchParams }: { searchParams: Promise<{ now?: string }> }) {
  const now = Number((await searchParams).now);
  return <PlantStages now={Number.isInteger(now) && now >= 0 && now <= 30 ? now : null} />;
}
