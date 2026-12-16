import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Undo2, FileMinus, X, Search, Loader2 } from "lucide-react";
import { fetchInvoices } from "../api/invoices";
import { formatAmount } from "../pos/utils/currency";
import { ROUTES } from "../routes";

const COPY = {
    credit: { title: "Credit Note - Select Invoice", header: "bg-red-600", Icon: Undo2 },
    debit: { title: "Debit Note - Select Invoice", header: "bg-amber-600", Icon: FileMinus },
};

// "Credit Note / Debit Note - Select Invoice": lists the customer invoices from the JSON list (compta/facture/fapi/list.php, searched by the server) that can
// take a note (validated or later: the invoice page offers "Create Credit Note" / "Create Debit Note" from status 1), and opens the chosen one, where the note
// itself is created through its JSON actions (credit_notes.php / debit_notes.php). Nothing is written from here.
export default function CreditNoteModalV2({ onClose, kind = "credit" }) {
    const navigate = useNavigate();
    const { title, header, Icon } = COPY[kind] ?? COPY.credit;
    const [rows, setRows] = useState(null);
    const [error, setError] = useState("");
    const [query, setQuery] = useState("");

    useEffect(() => {
        let alive = true;
        setError("");
        const timer = setTimeout(() => {
            fetchInvoices({ search: query.trim() || undefined, limit: 50, sort: "date", direction: "desc" })
                .then((r) => alive && setRows(r.items.filter((i) => Number(i.fk_statut) >= 1)))
                .catch((e) => alive && setError(e.message || "Could not load invoices"));
        }, query ? 300 : 0);
        return () => {
            alive = false;
            clearTimeout(timer);
        };
    }, [query]);

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
            <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl bg-slate-900 text-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className={`flex items-center justify-between ${header} px-5 py-4`}>
                    <p className="flex items-center gap-2 text-lg font-bold">
                        <Icon size={18} /> {title}
                    </p>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-white/80 hover:text-white"><X size={18} /></button>
                </div>
                <div className="p-4 pb-2">
                    <div className="flex items-center overflow-hidden rounded-md border border-slate-600">
                        <span className="grid h-10 w-10 place-items-center bg-slate-700"><Search size={15} /></span>
                        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoice ref or customer..." className="h-10 min-w-0 flex-1 bg-slate-800 px-3 text-sm outline-none" />
                    </div>
                </div>
                <div className="soft-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                    {error && <p className="py-6 text-center text-sm text-red-400">{error}</p>}
                    {!rows && !error && <p className="flex items-center justify-center gap-2 py-8 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" /> Loading invoices…</p>}
                    {rows && rows.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No invoices found.</p>}
                    {(rows || []).map((r) => (
                        <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                                onClose();
                                navigate(ROUTES.invoiceDetail.replace(":id", String(r.id)));
                            }}
                            className="flex w-full items-center justify-between border-b border-slate-700 py-3 text-left hover:bg-slate-800"
                        >
                            <span className="text-sm">
                                <b>{r.ref}</b> <span className="ml-1 text-xs text-slate-400">{r.third_party_name}</span>
                            </span>
                            <span className="text-right text-xs">
                                <span className="block text-slate-400">{r.invoice_date}</span>
                                <span className="block text-base font-bold">{formatAmount(r.total_ttc)}</span>
                            </span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
