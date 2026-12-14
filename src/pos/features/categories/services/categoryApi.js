import { fapiGet } from "../../../../api/fapiEnvelope";

// POS product categories from categories/fapi/list.php?type=product (the tag tree), replacing the old /api/pos/categories/index.php.
// Compared live on newecuenta (5 Dec 2026, GET only): the same 8 categories, ids, labels, descriptions, product counts and parents, in the
// same order. The tree is flattened parent first, in the shape the POS already reads.
export const fetchCategories = async () => {
    const d = await fapiGet("/categories/fapi/list.php", { type: "product", limit: 500 });
    const out = [];
    const walk = (nodes) => {
        for (const n of nodes ?? []) {
            out.push({
                id: Number(n.id),
                label: n.label,
                description: n.description ?? "",
                color: n.color ?? "",
                product_count: Number(n.count ?? 0),
                fk_parent: Number(n.parent_id ?? 0),
            });
            walk(n.children);
        }
    };
    walk(d.tree);
    return out;
};
