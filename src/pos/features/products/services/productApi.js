import { get } from "../../../services/axios";
import { getApiBaseUrl } from "../../../services/apiConfig";


const getApiOrigin = () => {
    const rawBase = getApiBaseUrl();
    return /^https?:\/\//.test(rawBase) ? new URL(rawBase).origin : "";
};

// The legacy API returns domain-relative photo paths (e.g. "/ecuenta9/htdocs/takeposnew/genimg/...").
export const buildProductImageUrl = (photoPath) => (photoPath ? `${getApiOrigin()}${photoPath}` : null);


const normalizeProduct = (product) => ({
    id: product.id,
    name: product.label,
    price: product.price_ttc,
    image: buildProductImageUrl(product.photo),
    ref: product.ref,
    barcode: product.barcode,
    stock: product.stock,
    categoryId: product.category_id,
    available: product.available,
    unit: product.unit_label,
    hasUom: product.has_uom,
    uomUnits: product.uom_units || [],
    tvaRate: Number(product.tva_tx) || 0,
    vatSrcCode: product.vat_src_code || product.default_vat_code || "",
});


// The POS product list on takepos/fapi/products.php (API #475, key-authenticated, 3 Dec 2026; POS-4): the rows of /api/pos/products/index.php plus the
// unit-of-measure choices (has_uom, uom_units) equal to the classic takeposnew/ajax/ajax.php getProducts, so the unit selector also works from the
// deployed site. 200 rows a page; every page is read.
export const fetchProducts = async ({ categoryId, search } = {}) => {
    const out = [];
    for (let page = 1, pages = 1; page <= pages && page <= 50; page++) {
        const params = new URLSearchParams({ page: String(page), limit: "200" });
        if (categoryId) params.set("category", categoryId);
        if (search) params.set("search", search);
        const d = (await get(`/takepos/fapi/products.php?${params.toString()}`))?.data ?? {};
        out.push(...(d.products ?? []));
        pages = Number(d.pagination?.pages ?? 1) || 1;
    }
    return out.map(normalizeProduct);
};
