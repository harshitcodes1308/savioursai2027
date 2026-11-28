import AdminSwitchLanding from "./AdminSwitchLanding";
import "../admin/admin.css";

export const metadata = { title: "Switching workspace — Saviours AI", robots: { index: false, follow: false } };

// Lives outside /admin so the admin layout doesn't show its sign-in form before the hand-off completes.
export default function AdminSwitchPage() {
  return <AdminSwitchLanding />;
}
