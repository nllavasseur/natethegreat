import { redirect } from "next/navigation";

// Now part of the totals.
export default function JobTimesPage() {
  redirect("/totals?view=times");
}
