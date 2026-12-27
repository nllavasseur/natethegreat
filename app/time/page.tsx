import { redirect } from "next/navigation";

// Moved to the Crew page. Older notifications still open this address.
export default function TimePage() {
  redirect("/team");
}
