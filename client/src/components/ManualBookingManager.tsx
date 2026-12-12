import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type EditItem = {
  description: string;
  startAt: string;
  endAt: string;
  quantity: string;
  unitPrice: string;
  notes: string;
};

const emptyItem = (): EditItem => ({ description: "", startAt: "", endAt: "", quantity: "1", unitPrice: "", notes: "" });
const toIso = (value: string) => value ? new Date(`${value}:00+03:00`).toISOString() : undefined;
const localDateTime = (value?: string | Date | null) => {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
};

export default function ManualBookingManager({ onChanged }: { onChanged: () => void }) {
  const api = trpc.admin;
  const utils = trpc.useUtils();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [cc, setCc] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<EditItem[]>([emptyItem()]);
  const list = api.listManualBookings.useQuery();
  const detail = api.getManualBooking.useQuery({ id: selectedId ?? 0 }, { enabled: selectedId != null });

  useEffect(() => {
    const value = detail.data;
    if (!value) return;
    setCc((value.ccEmails ?? []).join(", "));
    setReference(value.reference ?? "");
    setNotes(value.notes ?? "");
    const nextItems = value.items.map((item: { description?: string; startAt?: string | Date | null; endAt?: string | Date | null; quantity?: number; unitPrice?: number; notes?: string | null }) => ({
      description: item.description ?? "", startAt: localDateTime(item.startAt), endAt: localDateTime(item.endAt),
      quantity: String(item.quantity ?? 1), unitPrice: String(item.unitPrice ?? ""), notes: item.notes ?? "",
    }));
    setItems(nextItems.length ? nextItems : [emptyItem()]);
  }, [detail.data]);

  const refresh = async () => {
    await Promise.all([
      utils.admin.listManualBookings.invalidate(),
      selectedId ? utils.admin.getManualBooking.invalidate({ id: selectedId }) : Promise.resolve(),
    ]);
    onChanged();
  };
  const resend = api.resendManualBookingInvoice.useMutation({
    onSuccess: () => toast.success("Invoice email resent successfully."),
    onError: (error: any) => toast.error(error.message),
  });
  const updateBooking = api.updateManualBooking.useMutation({
    onSuccess: async result => {
      const emailStatus = result.email.sent ? "email sent" : "email failed";
      const whatsappStatus = result.whatsapp.sent
        ? `WhatsApp sent (${result.whatsapp.sent}/${result.whatsapp.attempted})`
        : "WhatsApp failed";
      const notify = result.email.sent && result.whatsapp.sent > 0 ? toast.success : toast.warning;
      notify(`Invoice #${result.manualBookingId ?? selectedId} updated; ${emailStatus}; ${whatsappStatus}.`);
      await refresh();
    },
    onError: error => toast.error(error.message),
  });
  const total = useMemo(() => items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0), [items]);
  const invalid = total <= 0 || total > 99_999_999.99 || items.some(item => !item.description || !Number(item.quantity) || Number(item.unitPrice) <= 0);
  const updateItem = (index: number, patch: Partial<EditItem>) => setItems(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  const payload = () => ({
    id: selectedId!,
    ccEmails: cc.split(/[,;\n]/).map(value => value.trim()).filter(Boolean),
    reference: reference || undefined, notes: notes || undefined,
    items: items.map(item => ({ description: item.description, startAt: toIso(item.startAt), endAt: toIso(item.endAt), timezone: "Africa/Nairobi" as const, quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), notes: item.notes || undefined })),
  });
  const save = () => {
    if (!selectedId || invalid) return;
    updateBooking.mutate(payload());
  };

  if (selectedId) return <div className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div><h3 className="text-xl font-bold">Edit service invoice #{selectedId}</h3><p className="text-sm text-muted-foreground">Changes update the existing invoice link.</p></div>
      <Button type="button" variant="outline" onClick={() => setSelectedId(null)}>Back to invoices</Button>
    </div>
    {detail.isLoading ? <Card className="p-6">Loading invoice…</Card> : detail.error ? <Card className="p-6 text-destructive">{detail.error.message}</Card> : <>
      <Card className="p-5 space-y-4"><h3 className="font-bold">Client</h3><div className="grid sm:grid-cols-3 gap-3"><div><Label>Name</Label><Input value={detail.data?.clientName ?? ""} readOnly/></div><div><Label>Email</Label><Input value={detail.data?.clientEmail ?? ""} readOnly/></div><div><Label>Phone</Label><Input value={detail.data?.clientPhone ?? ""} readOnly/></div></div><p className="text-xs text-muted-foreground">Client account details are read-only here so editing an invoice cannot change the customer's login or other bookings.</p><div><Label>CC emails</Label><Input value={cc} onChange={event => setCc(event.target.value)} placeholder="accounts@example.com, manager@example.com"/></div></Card>
      <div className="space-y-3">{items.map((item, index) => <Card className="p-5 space-y-3" key={index}><div className="flex items-center justify-between gap-3"><h3 className="font-bold">Service {index + 1}</h3>{items.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setItems(value => value.filter((_, i) => i !== index))}>Remove</Button>}</div><div><Label>Description</Label><Input value={item.description} onChange={event => updateItem(index, { description: event.target.value })}/></div><div className="grid sm:grid-cols-2 gap-3"><div><Label>Start (Nairobi time)</Label><Input type="datetime-local" value={item.startAt} onChange={event => updateItem(index, { startAt: event.target.value })}/></div><div><Label>End (optional)</Label><Input type="datetime-local" value={item.endAt} onChange={event => updateItem(index, { endAt: event.target.value })}/></div><div><Label>Quantity</Label><Input type="number" min="1" max="1000" value={item.quantity} onChange={event => updateItem(index, { quantity: event.target.value })}/></div><div><Label>Unit price (KES)</Label><Input type="number" min="0.01" max="99999999.99" step="0.01" value={item.unitPrice} onChange={event => updateItem(index, { unitPrice: event.target.value })}/></div></div><div><Label>Item notes</Label><Textarea value={item.notes} onChange={event => updateItem(index, { notes: event.target.value })}/></div></Card>)}</div>
      <Button type="button" variant="outline" onClick={() => setItems(value => [...value, emptyItem()])}>Add service item</Button>
      <Card className="p-5 space-y-3"><div><Label>Reference</Label><Input value={reference} onChange={event => setReference(event.target.value)}/></div><div><Label>Overall notes</Label><Textarea value={notes} onChange={event => setNotes(event.target.value)}/></div><div className="text-xl font-bold">Updated total: KSh {total.toLocaleString("en-KE")}</div><p className="text-xs text-muted-foreground">The total cannot be lower than the amount already paid.</p><p className="text-sm text-muted-foreground">Saving automatically sends the updated invoice to the client by email and WhatsApp.</p></Card>
      <Button type="button" className="w-full sm:w-auto" disabled={invalid || updateBooking.isPending} onClick={save}>{updateBooking.isPending ? "Saving & notifying client…" : "Save changes & notify client"}</Button>
    </>}
  </div>;

  const rows = list.data ?? [];
  return <div className="space-y-4">
    <div><h3 className="text-xl font-bold">Manual service invoices</h3><p className="text-sm text-muted-foreground">Edit an invoice or resend its current details to the client.</p></div>
    {list.isLoading ? <Card className="p-6">Loading invoices…</Card> : list.error ? <Card className="p-6 text-destructive">{list.error.message}</Card> : rows.length === 0 ? <Card className="p-6 text-muted-foreground">No manual service invoices yet.</Card> : <div className="space-y-3">{rows.map(row => <Card className="p-4" key={row.id}><div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"><div className="min-w-0"><div className="font-bold">#{row.id} · {row.clientName}</div><div className="text-sm text-muted-foreground break-all">{row.clientEmail}</div><div className="text-sm mt-1">KSh {Number(row.totalAmount).toLocaleString("en-KE")} · {String(row.paymentStatus).replaceAll("_", " ")}</div>{row.reference && <div className="text-xs text-muted-foreground mt-1">Ref: {row.reference}</div>}</div><div className="grid grid-cols-2 gap-2 w-full lg:w-auto"><Button type="button" variant="outline" onClick={() => setSelectedId(Number(row.id))}>Edit</Button><Button type="button" disabled={resend.isPending} onClick={() => { if (confirm(`Resend invoice #${row.id} to ${row.clientEmail}?`)) resend.mutate({ id: Number(row.id) }); }}>Resend email</Button></div></div></Card>)}</div>}
  </div>;
}
