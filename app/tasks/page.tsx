import { redirect } from "next/navigation";

// Tasks are on the calendar now. Old links still land somewhere useful.
export default function TasksPage() {
  redirect("/calendar");
}
