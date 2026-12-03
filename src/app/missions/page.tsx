import { redirect } from "next/navigation";

// The Test missions page moved into each module's Test tab. Old links go to the whole journeys page.
export default function MissionsMoved() {
  redirect("/journeys");
}
