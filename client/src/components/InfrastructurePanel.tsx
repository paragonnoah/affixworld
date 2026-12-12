import { trpc } from "@/lib/trpc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle, XCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";

const date = (value: unknown) => value ? new Date(value as string).toLocaleString() : "—";
const canResend = (subject: string) =>
  /^\[Affix\] Service booking #\d+$/.test(subject) ||
  /^\[Affix\] Reminder: complete setup for offline booking #\d+$/.test(subject);

export default function InfrastructurePanel() {
  const query = trpc.system.infrastructure.useQuery(undefined, { refetchInterval: 60_000 });
  const resend = trpc.system.resendEmailDelivery.useMutation({
    onSuccess: result => { toast.success(`Email resent to ${result.recipient}.`); query.refetch(); },
    onError: error => toast.error(error.message),
  });
  if (query.isLoading) return <Card className="p-8">Checking infrastructure…</Card>;
  if (!query.data) return <Card className="p-8 text-red-600">Infrastructure check failed: {query.error?.message}</Card>;
  const data = query.data;
  return <div className="space-y-6">
    <div className="flex items-center justify-between">
      <div><h2 className="text-2xl font-bold">Infrastructure Health</h2><p className="text-sm text-muted-foreground">Last checked {date(data.checkedAt)}</p></div>
      <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}><RefreshCw className={`w-4 h-4 mr-2 ${query.isFetching ? "animate-spin" : ""}`} />Refresh</Button>
    </div>
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Card className="p-5"><p className="text-sm text-muted-foreground">Database latency</p><p className="text-2xl font-bold">{data.databaseLatencyMs} ms</p></Card>
      <Card className="p-5"><p className="text-sm text-muted-foreground">Due reminders</p><p className="text-2xl font-bold">{data.dueReminders}</p></Card>
      <Card className="p-5"><p className="text-sm text-muted-foreground">Failed emails · 24h</p><p className={`text-2xl font-bold ${data.failedEmails24h ? "text-red-600" : "text-green-600"}`}>{data.failedEmails24h}</p></Card>
      <Card className="p-5"><p className="text-sm text-muted-foreground">Overall</p><p className="text-2xl font-bold text-green-600 capitalize">{data.status}</p></Card>
    </div>
    <Card className="p-5"><h3 className="font-semibold mb-4">Service configuration</h3><div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">{Object.entries(data.services).map(([name, ok]) => <div key={name} className="flex items-center gap-2 rounded-lg border p-3">{ok ? <CheckCircle className="w-5 h-5 text-green-600" /> : <XCircle className="w-5 h-5 text-red-600" />}<span className="text-sm capitalize">{name.replace(/([A-Z])/g, " $1")}</span></div>)}</div></Card>
    <Card className="overflow-hidden"><div className="p-5 border-b"><h3 className="font-semibold">Scheduled job history</h3></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="text-left p-3">Job</th><th className="text-left p-3">Status</th><th className="text-left p-3">Started</th><th className="text-left p-3">Finished</th><th className="text-left p-3">Error</th></tr></thead><tbody>{data.jobs.map((job: any) => <tr key={job.id} className="border-t"><td className="p-3 font-medium">{job.jobName}</td><td className={`p-3 ${job.status === "failed" ? "text-red-600" : job.status === "succeeded" ? "text-green-600" : "text-amber-600"}`}>{job.status}</td><td className="p-3">{date(job.startedAt)}</td><td className="p-3">{date(job.finishedAt)}</td><td className="p-3 text-red-600 max-w-xs truncate">{job.error ?? "—"}</td></tr>)}</tbody></table></div></Card>
    <Card className="overflow-hidden"><div className="p-5 border-b"><h3 className="font-semibold">Recent email delivery attempts</h3></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="text-left p-3">Recipient</th><th className="text-left p-3">Subject</th><th className="text-left p-3">Status</th><th className="text-left p-3">Time</th><th className="text-left p-3">Error</th><th className="text-left p-3">Action</th></tr></thead><tbody>{data.emails.map((mail: any) => <tr key={mail.id} className="border-t"><td className="p-3">{mail.recipient}</td><td className="p-3 max-w-sm truncate">{mail.subject}</td><td className={`p-3 ${mail.status === "failed" ? "text-red-600" : "text-green-600"}`}>{mail.status}</td><td className="p-3 whitespace-nowrap">{date(mail.createdAt)}</td><td className="p-3 text-red-600 max-w-xs truncate">{mail.error ?? "—"}</td><td className="p-3">{canResend(mail.subject) ? <Button type="button" size="sm" variant="outline" disabled={resend.isPending} onClick={() => { if (confirm(`Resend this email to ${mail.recipient}?`)) resend.mutate({ logId: Number(mail.id) }); }}>Resend</Button> : <span className="text-muted-foreground">—</span>}</td></tr>)}</tbody></table></div></Card>
    <Card className="overflow-hidden"><div className="p-5 border-b"><h3 className="font-semibold">Admin audit trail</h3></div><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr><th className="text-left p-3">Administrator</th><th className="text-left p-3">Action</th><th className="text-left p-3">Status</th><th className="text-left p-3">Time</th></tr></thead><tbody>{data.audits.map((audit: any) => <tr key={audit.id} className="border-t"><td className="p-3">{audit.actorName || audit.actorEmail || `User #${audit.actorUserId}`}</td><td className="p-3 font-mono text-xs">{audit.action}</td><td className={`p-3 ${audit.status === "failed" ? "text-red-600" : "text-green-600"}`}>{audit.status}</td><td className="p-3">{date(audit.createdAt)}</td></tr>)}</tbody></table></div></Card>
  </div>;
}
