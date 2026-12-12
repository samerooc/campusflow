import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/utils";
import { Card } from "@/components/ui/primitives";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const supabase = await createClient();
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Security &amp; Audit Logs</h1>
        <p className="text-xs text-slate-500">
          Immutable trail of administrative, registration, and check-in actions.
        </p>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Metadata</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(logs ?? []).length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No audit events recorded yet.
                </td>
              </tr>
            ) : (
              (logs ?? []).map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-2.5">{log.actor_email || log.actor_id || "system"}</td>
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-900">{log.action}</td>
                  <td className="px-4 py-2.5">{log.entity_type}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}