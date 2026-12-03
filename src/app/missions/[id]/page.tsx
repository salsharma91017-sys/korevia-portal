import { redirect } from "next/navigation";

// Old mission links: missions now live in each module's Test tab (journeys on the Journeys page).
export default function MissionMoved() {
  redirect("/journeys");
}
