import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/permissions";
import { updateProfileAction } from "@/lib/actions/admin";
import { PublicHeader } from "@/components/layout/public-header";
import { Button, Card, Input, Label, Textarea } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/auth/login?redirectTo=/profile");

  async function handleSave(formData: FormData) {
    "use server";
    await updateProfileAction({
      full_name: String(formData.get("full_name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      student_or_employee_id: String(formData.get("student_or_employee_id") ?? ""),
      bio: String(formData.get("bio") ?? ""),
    });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-slate-900">Profile Settings</h1>
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>

        <Card className="p-6">
          <form action={handleSave} className="space-y-4">
            <div>
              <Label>Email</Label>
              <Input value={ctx.email} disabled />
            </div>
            <div>
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                name="full_name"
                required
                defaultValue={ctx.profile?.full_name ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                name="phone"
                defaultValue={ctx.profile?.phone ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="student_or_employee_id">Student / Employee ID</Label>
              <Input
                id="student_or_employee_id"
                name="student_or_employee_id"
                defaultValue={ctx.profile?.student_or_employee_id ?? ""}
              />
            </div>
            <div>
              <Label htmlFor="bio">Bio</Label>
              <Textarea
                id="bio"
                name="bio"
                defaultValue={ctx.profile?.bio ?? ""}
              />
            </div>
            <Button type="submit">Save Profile</Button>
          </form>
        </Card>
      </main>
    </div>
  );
}