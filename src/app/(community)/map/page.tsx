import { WorldHeading } from "@/components/world-heading";
import { CollegeMap } from "@/features/map/college-map";
import { collegeMap } from "@/features/map/data";
import { requireUser } from "@/lib/auth/session";
export const metadata = { title: "Карта колледжа" };
export default async function MapPage() {
  await requireUser("/map");
  return <><WorldHeading world="map" title="Атлас колледжа" description="Исследуй этажи и находи помещения."/><CollegeMap map={collegeMap} /></>;
}
