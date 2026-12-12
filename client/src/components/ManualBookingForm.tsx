import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { FilePlus2 } from "lucide-react";
import ManualBookingManager from "./ManualBookingManager";
import {
  hasManualBookingDraftContent,
  MANUAL_BOOKING_DRAFT_KEY,
  parseManualBookingDraft,
  type ManualBookingDraftItem,
} from "./manualBookingDraft";

type Item = ManualBookingDraftItem;
const emptyItem = (): Item => ({ description: "", startAt: "", endAt: "", quantity: "1", unitPrice: "", notes: "" });
const toIso = (value: string) => value ? new Date(`${value}:00+03:00`).toISOString() : undefined;

export default function ManualBookingForm({ onCreated }: { onCreated: () => void }) {
  const [mode, setMode] = useState<"create" | "manage">("create");
  const [client, setClient] = useState({ name: "", email: "", phone: "" });
  const [cc, setCc] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<Item[]>([emptyItem()]);
  const [draftReady, setDraftReady] = useState(false);
  const create = trpc.admin.createManualBooking.useMutation({
    onSuccess: result => { localStorage.removeItem(MANUAL_BOOKING_DRAFT_KEY); toast.success(`Manual booking #${result.manualBookingId} created. Email: ${result.email.sent ? "sent" : "failed"}; WhatsApp: ${result.whatsapp.sent}/${result.whatsapp.attempted}.`); window.open(result.invoiceUrl, "_blank", "noopener,noreferrer"); setClient({ name: "", email: "", phone: "" }); setCc(""); setItems([emptyItem()]); setNotes(""); setReference(""); onCreated(); },
    onError: error => toast.error(error.message),
  });
  useEffect(() => {
    try {
      const saved = parseManualBookingDraft(localStorage.getItem(MANUAL_BOOKING_DRAFT_KEY));
      if (saved) {
        setClient(saved.client);
        setCc(saved.cc);
        setReference(saved.reference);
        setNotes(saved.notes);
        setItems(saved.items);
        toast.info("Your unfinished manual booking was restored.");
      }
    } catch {
      localStorage.removeItem(MANUAL_BOOKING_DRAFT_KEY);
    } finally {
      setDraftReady(true);
    }
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    const timer = window.setTimeout(() => {
      const draft = { client, cc, reference, notes, items };
      if (hasManualBookingDraftContent(draft))
        localStorage.setItem(MANUAL_BOOKING_DRAFT_KEY, JSON.stringify(draft));
      else localStorage.removeItem(MANUAL_BOOKING_DRAFT_KEY);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftReady, client, cc, reference, notes, items]);
  const total = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0), 0);
  const update = (index: number, patch: Partial<Item>) => setItems(current => current.map((item, i) => i === index ? { ...item, ...patch } : item));
  const submit = () => create.mutate({
    client,
    ccEmails: cc.split(/[,;\n]/).map(v => v.trim()).filter(Boolean),
    reference: reference || undefined, notes: notes || undefined,
    paymentStatus: "awaiting_payment", amountPaid: 0,
    items: items.map(item => ({ description: item.description, startAt: toIso(item.startAt), endAt: toIso(item.endAt), timezone: "Africa/Nairobi", quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), notes: item.notes || undefined })),
  });
  const actionMenu = <div className="space-y-2">
    <Label htmlFor="manual-services-action">Manual services action</Label>
    <Select value={mode} onValueChange={value => setMode(value as "create" | "manage")}>
      <SelectTrigger id="manual-services-action" className="w-full sm:max-w-sm">
        <SelectValue placeholder="Choose an action" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="create">Create invoice</SelectItem>
        <SelectItem value="manage">Manage invoices</SelectItem>
      </SelectContent>
    </Select>
  </div>;
  if (mode === "manage") return <div className="space-y-5">
    {actionMenu}
    <ManualBookingManager onChanged={onCreated}/>
  </div>;
  return <div className="space-y-5">
    {actionMenu}
    <Card className="p-5 space-y-4"><h3 className="font-bold">Client</h3><div className="grid sm:grid-cols-3 gap-3">{(["name","email","phone"] as const).map(key => <div key={key}><Label className="capitalize">{key}</Label><Input type={key === "email" ? "email" : "text"} value={client[key]} onChange={e => setClient({ ...client, [key]: e.target.value })} required /></div>)}</div><div><Label>CC emails (optional)</Label><Input value={cc} onChange={e => setCc(e.target.value)} placeholder="accounts@example.com, manager@example.com"/><p className="text-xs text-muted-foreground mt-1">Separate multiple addresses with commas. The client remains the primary recipient. CC recipients can see every other email address included in CC.</p></div></Card>
    <div className="space-y-3">{items.map((item, index) => <Card className="p-5 space-y-3" key={index}><div className="flex justify-between"><h3 className="font-bold">Service {index + 1}</h3>{items.length > 1 && <Button type="button" size="sm" variant="ghost" onClick={() => setItems(v => v.filter((_, i) => i !== index))}>Remove</Button>}</div><div><Label>Description</Label><Input value={item.description} onChange={e => update(index,{description:e.target.value})} placeholder="Airport pickup"/></div><div className="grid sm:grid-cols-2 gap-3"><div><Label>Start (Nairobi time)</Label><Input type="datetime-local" value={item.startAt} onChange={e => update(index,{startAt:e.target.value})}/></div><div><Label>End (optional)</Label><Input type="datetime-local" value={item.endAt} onChange={e => update(index,{endAt:e.target.value})}/></div><div><Label>Quantity</Label><Input type="number" min="1" max="1000" value={item.quantity} onChange={e => update(index,{quantity:e.target.value})}/></div><div><Label>Unit price (KES)</Label><Input type="number" min="0.01" max="99999999.99" step="0.01" value={item.unitPrice} onChange={e => update(index,{unitPrice:e.target.value})}/></div></div><div><Label>Item notes</Label><Textarea value={item.notes} onChange={e => update(index,{notes:e.target.value})}/></div></Card>)}</div>
    <Button type="button" variant="outline" onClick={() => setItems(v => [...v, emptyItem()])}>Add service item</Button>
    <Card className="p-5 space-y-3"><div><Label>Reference</Label><Input value={reference} onChange={e => setReference(e.target.value)}/></div><div><Label>Overall notes</Label><Textarea value={notes} onChange={e => setNotes(e.target.value)}/></div><div className="text-xl font-bold">Invoice total: KSh {total.toLocaleString("en-KE")}</div></Card>
    <Button type="button" className="min-h-12 w-full sm:w-auto border-2 border-[#E8460A] bg-[#E8460A] px-6 text-base font-extrabold text-white shadow-md shadow-orange-950/20 hover:border-[#cf3d08] hover:bg-[#cf3d08] hover:text-white focus-visible:ring-2 focus-visible:ring-[#E8460A] focus-visible:ring-offset-2" disabled={create.isPending || !client.name || !client.email || !client.phone || total <= 0 || total > 99_999_999.99 || items.some(item => !item.description || !Number(item.quantity) || Number(item.unitPrice) <= 0)} onClick={submit}><FilePlus2 className="size-5" />{create.isPending ? "Creating invoice…" : "Create booking, invoice & send"}</Button>
  </div>;
}
