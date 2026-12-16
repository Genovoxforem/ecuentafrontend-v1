import { get } from "../../../services/axios";

// GET takepos/fapi/tables.php (API #386, X-API-Key, {success, data, message, errors}):
//   data.floors  [{ floor: "1", tables: 34, occupied: 1 }, ...]          (floor is a string)
//   data.tables  [{ id, label, floor, occupied, status, leftpos, toppos, open_order: null | { id, ref, token, total_ttc, date, item_count, ordered_count, preparing_count, ready_count, served_count } }, ...]
//   data.totals  { tables, occupied }, data.basis (the endpoint's own words for what "occupied" means)
// `id` is the POS place of the table (VIP1 = 1 = the "POS1-1" ref_client of its open invoice), so it is what the order is saved against.

export const fetchTablesPayload = async () => {
    const res = await get("/takepos/fapi/tables.php");
    if (res?.success === false) throw new Error(res.message || "Failed to load tables");
    const data = res?.data;
    if (!data || !Array.isArray(data.tables) || !Array.isArray(data.floors)) {
        throw new Error("takepos/fapi/tables.php did not answer with floors and tables");
    }
    return data;
};

const toNullableNumber = (value) => {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
};

// The shape used by the POS table modal and selector.
export const toPosTable = (t) => ({
    id: t.id,
    label: t.label,
    occupied: t.occupied === true,
    status: typeof t.status === "string" ? t.status.trim() : null,
    invoiceId: t.open_order?.id ?? null,
    invoiceRef: t.open_order?.ref ?? null,
    leftPosition: toNullableNumber(t.leftpos),
    topPosition: toNullableNumber(t.toppos),
    itemCount: toNullableNumber(t.open_order?.item_count),
    orderedCount: toNullableNumber(t.open_order?.ordered_count),
    preparingCount: toNullableNumber(t.open_order?.preparing_count),
    readyCount: toNullableNumber(t.open_order?.ready_count),
    servedCount: toNullableNumber(t.open_order?.served_count),
    floor: t.floor ?? null,
    totalTtc: Number(t.open_order?.total_ttc) || 0,
});

export const toPosFloor = (f) => ({
    floor: String(f.floor),
    tables: Number(f.tables) || 0,
    occupied: Number(f.occupied) || 0,
});

// Floors in numeric order ("10" would sort before "2" as text); tables stay in the order the endpoint sends them (label order, as the classic list).
export const fetchFloorPlan = async () => {
    const data = await fetchTablesPayload();
    return {
        floors: data.floors.map(toPosFloor).sort((a, b) => Number(a.floor) - Number(b.floor)),
        tables: data.tables.map(toPosTable),
    };
};
