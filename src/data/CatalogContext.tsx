import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type InventoryItem = readonly [
  code: string,
  name: string,
  category: string,
  groupId: string,
];

export function compareInventoryItems(
  first: InventoryItem,
  second: InventoryItem,
) {
  return (
    first[0].localeCompare(second[0], undefined, {
      sensitivity: "base",
      numeric: true,
    }) || first[1].localeCompare(second[1], undefined, { sensitivity: "base" })
  );
}

type ProductRow = {
  id: number | string;
  product_name: string | null;
  category_id: number | string | null;
  product_image_url: string | null;
  unit_label: string | null;
  availability: string | null;
  status: string | null;
};

type VariationRow = {
  id: number | string;
  product_id: number | string;
  variation_name: string | null;
  display_label: string | null;
  class_name: string | null;
  sku_code: string | null;
  barcode: string | null;
  branch_name: string | null;
  branch_code: string | null;
  availability: string | null;
  variation_group_id: number | string | null;
};

type CategoryRow = {
  id: number | string;
  category_title: string;
  category_image_url: string | null;
  category_slug: string | null;
  status: string;
};

type MediaRow = {
  id: number | string;
  product_id: number | string;
  variation_id: number | string | null;
  media_url: string | null;
  thumbnail_url: string | null;
  is_primary: boolean | null;
  sort_order: number | null;
};

type ApiCatalog = {
  products: ProductRow[];
  variations: VariationRow[];
  categories: CategoryRow[];
  media: MediaRow[];
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
  string | undefined;

const catalogQueries = {
  products:
    "/products?select=id,product_name,category_id,product_image_url,unit_label,availability,status&order=id.asc",
  variations:
    "/product_variations?select=id,product_id,variation_name,display_label,class_name,sku_code,barcode,branch_name,branch_code,availability,variation_group_id&order=id.asc",
  categories:
    "/product_categories?select=id,category_title,category_image_url,category_slug,status&status=eq.Active&order=category_title.asc",
  media:
    "/product_media?select=id,product_id,variation_id,media_url,thumbnail_url,is_primary,sort_order&media_type=eq.image&status=eq.Active&order=is_primary.desc,sort_order.asc,id.asc",
};

async function fetchRows(
  path: string,
  signal: AbortSignal,
): Promise<unknown[]> {
  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local, then restart Vite.",
    );
  }

  async function fetchPage(offset: number) {
    const url = new URL(`/rest/v1${path}`, supabaseUrl);
    url.searchParams.set("limit", "1000");
    url.searchParams.set("offset", String(offset));
    const response = await fetch(url, {
      signal,
      headers: {
        apikey: supabaseKey as string,
        Authorization: `Bearer ${supabaseKey}`,
        Prefer: "count=exact",
      },
    });
    if (!response.ok)
      throw new Error(
        `Supabase request failed (${response.status}) for ${url.pathname}.`,
      );
    const page: unknown = await response.json();
    if (!Array.isArray(page))
      throw new Error("Unexpected Supabase catalog response.");
    const total = Number(response.headers.get("content-range")?.split("/")[1]);
    return { page, total };
  }

  const first = await fetchPage(0);
  const rows = [...first.page];
  if (Number.isFinite(first.total)) {
    for (let offset = 1000; offset < first.total; offset += 4000) {
      const offsets = [
        offset,
        offset + 1000,
        offset + 2000,
        offset + 3000,
      ].filter((value) => value < first.total);
      const pages = await Promise.all(offsets.map(fetchPage));
      for (const { page } of pages) rows.push(...page);
    }
    return rows;
  }
  for (let offset = 1000; rows.length === offset; offset += 1000) {
    const { page } = await fetchPage(offset);
    rows.push(...page);
  }
  return rows;
}

async function fetchCatalog(signal: AbortSignal): Promise<ApiCatalog> {
  const [products, variations, categories, media] = await Promise.all([
    fetchRows(catalogQueries.products, signal),
    fetchRows(catalogQueries.variations, signal),
    fetchRows(catalogQueries.categories, signal),
    fetchRows(catalogQueries.media, signal),
  ]);
  return {
    products: products as ProductRow[],
    variations: variations as VariationRow[],
    categories: categories as CategoryRow[],
    media: media as MediaRow[],
  };
}

export type CatalogGroup = {
  id: string;
  label: string;
  category: string;
  codes: string[];
};

export type CatalogDetails = {
  productName: string;
  unitLabel: string;
  status: string;
  imageUrl: string | null;
  thumbnailUrl: string | null;
  availability: string;
  barcode: string | null;
};

type CatalogData = {
  items: InventoryItem[];
  categories: string[];
  categoryImages: Record<string, string>;
  groups: CatalogGroup[];
  detailsByGroupId: Record<string, CatalogDetails>;
  totalProductCodes: number;
};

type CatalogState = CatalogData & {
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

const emptyCatalog: CatalogData = {
  items: [],
  categories: ["All"],
  categoryImages: {},
  groups: [],
  detailsByGroupId: {},
  totalProductCodes: 0,
};

const CatalogContext = createContext<CatalogState | null>(null);

function normalizeCatalog(data: ApiCatalog): CatalogData {
  if (
    !Array.isArray(data.products) ||
    !Array.isArray(data.variations) ||
    !Array.isArray(data.categories) ||
    !Array.isArray(data.media)
  ) {
    throw new Error("The catalog API returned an invalid response.");
  }

  const categoriesById = new Map(
    data.categories.map((category) => [
      String(category.id),
      category.category_title,
    ]),
  );
  const productsById = new Map(
    data.products.map((product) => [String(product.id), product]),
  );
  const mediaByVariation = new Map<string, MediaRow>();
  const mediaByProduct = new Map<string, MediaRow>();
  for (const media of data.media) {
    if (!media.media_url && !media.thumbnail_url) continue;
    if (media.variation_id != null) {
      const key = String(media.variation_id);
      if (!mediaByVariation.has(key)) mediaByVariation.set(key, media);
    } else {
      const key = String(media.product_id);
      if (!mediaByProduct.has(key)) mediaByProduct.set(key, media);
    }
  }
  const categoryImages = Object.fromEntries(
    data.categories
      .filter((category) => category.category_image_url)
      .map((category) => [
        category.category_title,
        category.category_image_url as string,
      ]),
  );
  const items = new Map<string, InventoryItem>();
  const groups = new Map<string, CatalogGroup>();
  const detailsByGroupId: Record<string, CatalogDetails> = {};
  const imagePriorityByGroupId: Record<string, number> = {};

  for (const variation of data.variations) {
    if (variation.availability !== "Available") continue;
    const code = variation.sku_code?.trim();
    const product = productsById.get(String(variation.product_id));
    if (!code || !product) continue;

    const productName = product.product_name?.trim() || "Unnamed product";
    const variationName =
      variation.display_label?.trim() || variation.variation_name?.trim() || "";
    const name =
      variationName && variationName !== productName
        ? `${productName} · ${variationName}`
        : productName;
    const category =
      categoriesById.get(String(product.category_id)) || "Uncategorized";
    const groupId =
      variation.variation_group_id == null
        ? `product:${product.id}`
        : `group:${variation.variation_group_id}`;
    const productMedia = mediaByProduct.get(String(product.id));
    const variationMedia = mediaByVariation.get(String(variation.id));
    if (!items.has(groupId)) {
      items.set(groupId, [code, name, category, groupId]);
      detailsByGroupId[groupId] = {
        productName,
        unitLabel: product.unit_label || "units",
        status: product.status || "Unknown",
        imageUrl: productMedia?.media_url || product.product_image_url,
        thumbnailUrl:
          productMedia?.thumbnail_url ||
          productMedia?.media_url ||
          product.product_image_url,
        availability: variation.availability,
        barcode: variation.barcode,
      };
    }
    if (variationMedia) {
      const priority = variation.branch_name === "Both" ? 2 : 1;
      if (priority > (imagePriorityByGroupId[groupId] ?? 0)) {
        detailsByGroupId[groupId].imageUrl =
          variationMedia.media_url || variationMedia.thumbnail_url;
        detailsByGroupId[groupId].thumbnailUrl =
          variationMedia.thumbnail_url || variationMedia.media_url;
        imagePriorityByGroupId[groupId] = priority;
      }
    }
    let group = groups.get(groupId);
    if (!group) {
      group = {
        id: groupId,
        label:
          variation.variation_group_id == null
            ? productName
            : `${productName} · ${variationName || code}`,
        category,
        codes: [],
      };
      groups.set(groupId, group);
    }
    if (!group.codes.includes(code)) group.codes.push(code);
  }

  return {
    items: [...items.values()].sort(compareInventoryItems),
    categories: [
      "All",
      ...new Set([
        ...categoriesById.values(),
        ...[...items.values()].map((item) => item[2]),
      ]),
    ],
    categoryImages,
    groups: [...groups.values()],
    detailsByGroupId,
    totalProductCodes: new Set(
      data.variations
        .map((variation) => variation.sku_code?.trim())
        .filter((code): code is string => Boolean(code)),
    ).size,
  };
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CatalogData>(emptyCatalog);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog(controller.signal)
      .then((catalog) => {
        setData(normalizeCatalog(catalog));
        setError(null);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not load the catalog.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [refreshToken]);

  const refresh = () => {
    setLoading(true);
    setRefreshToken((value) => value + 1);
  };

  return (
    <CatalogContext.Provider value={{ ...data, loading, error, refresh }}>
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog() {
  const catalog = useContext(CatalogContext);
  if (!catalog)
    throw new Error("useCatalog must be used inside CatalogProvider");
  return catalog;
}
