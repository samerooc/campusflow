import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/env";
import { getAuthContext } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { bootstrapSuperAdminAction } from "@/lib/actions/admin";
import { PublicHeader } from "@/components/layout/public-header";
import { Alert, Button, Card } from "@/components/ui/primitives";

export default async function SetupPage() {
  const configured = isSupabaseConfigured();
  const ctx = configured ? await getAuthContext() : null;

  let superAdminExists = false;
  let dbConnected = false;

  if (configured) {
    try {
      const supabase = await createClient();
      const { data: role } = await supabase
        .from("roles")
        .select("id")
        .eq("key", "super_admin")
        .maybeSingle();
      if (role) {
        dbConnected = true;
        const { count } = await supabase
          .from("memberships")
          .select("id", { count: "exact", head: true })
          .eq("role_id", role.id)
          .eq("status", "active");
        superAdminExists = (count ?? 0) > 0;
      }
    } catch {
      dbConnected = false;
    }
  }

  async function handleBootstrap() {
    "use server";
    await bootstrapSuperAdminAction();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicHeader />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">CampusFlow Platform Setup</h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your Supabase backend and initialize the first Super Administrator without modifying code.
          </p>
        </div>

        <Card className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">1. Environment & Database Status</h2>
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Supabase Env Vars</div>
              <div className="mt-1 font-medium">
                {configured ? "Configured" : "Missing NEXT_PUBLIC_SUPABASE_URL / ANON_KEY"}
              </div>
            </div>
            <div className="rounded border border-slate-200 p-3">
              <div className="text-xs text-slate-500">Database Schema</div>
              <div className="mt-1 font-medium">
                {dbConnected ? "Connected & Migrated" : "Not connected / migrations pending"}
              </div>
            </div>
          </div>
          {!configured ? (
            <Alert tone="warning" title="Action Required">
              Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase project URL,
              anon key, service role key, and a 32+ character <code>QR_SIGNING_SECRET</code>, then run
              the SQL migrations in <code>supabase/migrations/</code>.
            </Alert>
          ) : null}
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">2. First Super Admin Bootstrap</h2>
          {superAdminExists ? (
            <Alert tone="success">
              A Super Admin is already configured. Use the{" "}
              <Link href="/admin" className="underline font-medium">
                Admin Portal
              </Link>{" "}
              to manage institutions, departments, and roles.
            </Alert>
          ) : !ctx ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Sign up or sign in with the account that should become the initial platform Super Admin.
              </p>
              <div className="flex gap-2">
                <Link href="/auth/register">
                  <Button variant="primary">Create Admin Account</Button>
                </Link>
                <Link href="/auth/login?redirectTo=/setup">
                  <Button variant="outline">Sign in</Button>
                </Link>
              </div>
            </div>
          ) : (
            <form action={handleBootstrap} className="space-y-3">
              <p className="text-sm text-slate-600">
                Signed in as <strong>{ctx.email}</strong>. Click below to claim the initial Super Admin
                role (this action is permanently locked once one Super Admin exists).
              </p>
              <Button type="submit" disabled={!dbConnected}>
                Claim Initial Super Admin Role
              </Button>
            </form>
          )}
        </Card>
      </main>
    </div>
  );
}