import { post } from "../../../services/axios";
import { fapiGet } from "../../../../api/fapiEnvelope";

// The customer picker reads societe/fapi/list.php (type=customer) and societe/fapi/get.php, replacing the old /api/customers/index.php
// action=list / detail. Compared live on newecuenta (5 Dec 2026, GET only): the same 3 customers in the same order, the same row for a
// search ("walk" -> Walking), the same paging, and the same id / name / email / phone / tpin / code_client values the POS shows. The fapi
// rows have no idprof1 (the TPIN is `tpin`, the same value), so it is copied across for code that still reads idprof1.
const customerRow = (c) => ({
    id: Number(c.id),
    name: c.name,
    name_alias: c.name_alias ?? "",
    code_client: c.code_client ?? null,
    email: c.email || null,
    phone: c.phone || null,
    address: c.address ?? "",
    zip: c.zip || null,
    town: c.town || null,
    tpin: c.tpin ?? "",
    idprof1: c.tpin ?? "",
    client: c.client,
    status: c.status,
    country: c.country ?? "",
    country_code: c.country_code ?? "",
    outstanding_balance: c.outstanding_balance ?? 0,
});

export const fetchCustomers = async (search = "", limit = 20) => {
    const d = await fapiGet("/societe/fapi/list.php", { type: "customer", limit, ...(search.trim() ? { search: search.trim() } : {}) });
    return (d.items ?? []).map(customerRow);
};


// offset is always a multiple of limit here (posCache pages through with one page size), so it maps to the fapi's page number.
export const fetchCustomersPage = async (limit, offset) => {
    const d = await fapiGet("/societe/fapi/list.php", { type: "customer", limit, page: Math.floor(offset / limit) + 1 });
    return { customers: (d.items ?? []).map(customerRow), totalCount: Number(d.pagination?.total ?? 0) };
};

export const fetchCustomerById = async (id) => customerRow(await fapiGet("/societe/fapi/get.php", { id }));
 
// Add customer from the POS on takepos/fapi/customer.php (API #479, key-authenticated, 3 Dec 2026; POS-8): the same third party as the classic
// takeposnew/api/customer.php (customer flag, numbered customer code, TPIN in idprof1, country, not VAT-liable) plus the TPIN rule of societe/fapi
// (10 digits for Zambia); every error is a 422 before any write. It replaces both the session-only customer.php and the earlier fallback
// /api/customers create, which fails on this instance (customer code required) and loses the TPIN.
export const createCustomer = async (payload) => {
    const res = await post("/takepos/fapi/customer.php", {
        name: payload.name,
        email: payload.email || "",
        phone: payload.phone || "",
        idprof1: payload.tpin || "",
        address: payload.address || "",
        zipcode: payload.zip || "",
        town: payload.town || "",
    });
    const d = res?.data ?? {};
    return {
        id: Number(d.id),
        name: d.name,
        email: d.email,
        phone: d.phone,
        tpin: d.tpin ?? d.idprof1,
        address: d.address,
        zip: d.zip,
        town: d.town,
    };
};
