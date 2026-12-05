import { get, post } from "../../../services/axios";


export const fetchCustomers = async (search = "", limit = 20) => {
    const params = new URLSearchParams({ action: "list", limit: String(limit) });
    if (search.trim()) params.set("search", search.trim());
    const res = await get(`/api/customers/index.php?${params.toString()}`);
    return res.customers;
};


export const fetchCustomersPage = async (limit, offset) => {
    const params = new URLSearchParams({ action: "list", limit: String(limit), offset: String(offset) });
    const res = await get(`/api/customers/index.php?${params.toString()}`);
    return { customers: res.customers, totalCount: res.total_count };
};

export const fetchCustomerById = async (id) => {
    const res = await get(`/api/customers/index.php?action=detail&id=${id}`);
    return res.customer;
};
 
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
