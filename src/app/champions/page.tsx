import { redirect } from "next/navigation";

export default function ChampionsRedirectPage() {
  redirect("/stats/units");
}
