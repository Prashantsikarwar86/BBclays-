/**
 * columnMapping.ts
 * Enterprise-grade fuzzy column mapping engine.
 * Uses: normalization → synonym dictionary → Levenshtein fuzzy matching.
 * No external dependencies required.
 */

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────

export type InventoryField =
  | 'name'
  | 'brand'
  | 'description'
  | 'price'
  | 'original_price'
  | 'discount_percent'
  | 'stock'
  | 'category'
  | 'image_url'
  | 'model'
  | 'ram'
  | 'rom'
  | 'rating'
  | 'reviews_count';

export type MappingConfidence = 'exact' | 'synonym' | 'fuzzy-auto' | 'fuzzy-suggest' | 'unmapped';

export interface ColumnMapping {
  /** The original raw header from the uploaded file */
  rawHeader: string;
  /** The normalized version used for matching */
  normalizedHeader: string;
  /** The target inventory field (null if unmapped) */
  mappedTo: InventoryField | null;
  /** How the mapping was determined */
  confidence: MappingConfidence;
  /** 0–1 similarity score (1 = perfect) */
  score: number;
  /** Alternative candidates sorted by score (for user to pick from) */
  suggestions: Array<{ field: InventoryField; score: number }>;
}

export interface MappingResult {
  mappings: ColumnMapping[];
  unmappedHeaders: string[];
  suggestHeaders: string[];
  autoMappedHeaders: string[];
}

// ─────────────────────────────────────────────────────────────
// MANDATORY FIELDS
// ─────────────────────────────────────────────────────────────

export const MANDATORY_FIELDS: InventoryField[] = ['name', 'brand', 'price', 'stock'];

export function isMandatory(field: InventoryField): boolean {
  return MANDATORY_FIELDS.includes(field);
}

// ─────────────────────────────────────────────────────────────
// ALL INVENTORY FIELD LABELS (for UI display)
// ─────────────────────────────────────────────────────────────

export const FIELD_LABELS: Record<InventoryField, string> = {
  name: 'Product Name',
  brand: 'Brand',
  description: 'Description',
  price: 'Price (₹)',
  original_price: 'Original Price',
  discount_percent: 'Discount %',
  stock: 'Stock / Quantity',
  category: 'Category',
  image_url: 'Image URL',
  model: 'Model Number',
  ram: 'RAM',
  rom: 'Storage / ROM',
  rating: 'Rating',
  reviews_count: 'Reviews Count',
};

export const ALL_INVENTORY_FIELDS: InventoryField[] = Object.keys(FIELD_LABELS) as InventoryField[];

// ─────────────────────────────────────────────────────────────
// SYNONYM DICTIONARY
// Key = normalized synonym, Value = target InventoryField
// ─────────────────────────────────────────────────────────────

const SYNONYM_MAP: Record<string, InventoryField> = {
  // name
  'product name': 'name',
  'product title': 'name',
  'item name': 'name',
  'item title': 'name',
  'title': 'name',
  'sku name': 'name',
  'product': 'name',
  'goods name': 'name',

  // brand
  'manufacturer': 'brand',
  'make': 'brand',
  'vendor': 'brand',
  'company': 'brand',
  'supplier': 'brand',
  'oem': 'brand',
  'brand name': 'brand',

  // description
  'desc': 'description',
  'details': 'description',
  'product description': 'description',
  'item description': 'description',
  'info': 'description',
  'product info': 'description',
  'notes': 'description',
  'remarks': 'description',

  // price
  'unit price': 'price',
  'sale price': 'price',
  'mrp': 'price',
  'selling price': 'price',
  'cost': 'price',
  'retail price': 'price',
  'sp': 'price',
  'net price': 'price',
  'offer price': 'price',

  // original_price
  'original price': 'original_price',
  'list price': 'original_price',
  'market price': 'original_price',
  'max price': 'original_price',

  // discount_percent
  'discount': 'discount_percent',
  'discount percent': 'discount_percent',
  'disc percent': 'discount_percent',
  'off percent': 'discount_percent',

  // stock
  'quantity': 'stock',
  'qty': 'stock',
  'inventory': 'stock',
  'available': 'stock',
  'units': 'stock',
  'count': 'stock',
  'available qty': 'stock',
  'available quantity': 'stock',
  'in stock': 'stock',
  'stock qty': 'stock',
  'on hand': 'stock',
  'warehouse qty': 'stock',

  // category
  'type': 'category',
  'product type': 'category',
  'category name': 'category',
  'dept': 'category',
  'department': 'category',
  'product category': 'category',
  'cat': 'category',

  // image_url
  'image': 'image_url',
  'photo': 'image_url',
  'img': 'image_url',
  'thumbnail': 'image_url',
  'picture': 'image_url',
  'url': 'image_url',
  'image link': 'image_url',
  'photo url': 'image_url',
  'pic url': 'image_url',

  // model
  'model number': 'model',
  'part number': 'model',
  'model no': 'model',
  'sku': 'model',
  'part no': 'model',
  'item code': 'model',
  'product code': 'model',

  // ram
  'memory': 'ram',
  'ram size': 'ram',
  'ram memory': 'ram',

  // rom
  'storage': 'rom',
  'rom size': 'rom',
  'ssd': 'rom',
  'hdd': 'rom',
  'disk': 'rom',
  'internal storage': 'rom',

  // rating
  'stars': 'rating',
  'review rating': 'rating',
  'average rating': 'rating',
  'avg rating': 'rating',

  // reviews_count
  'reviews': 'reviews_count',
  'review count': 'reviews_count',
  'number of reviews': 'reviews_count',
  'no of reviews': 'reviews_count',
  'total reviews': 'reviews_count',
};

// ─────────────────────────────────────────────────────────────
// NORMALIZATION
// ─────────────────────────────────────────────────────────────

/**
 * Normalize a header string:
 * - Lowercase
 * - Trim
 * - Replace underscores/hyphens/dots with spaces
 * - Remove all special characters except spaces
 * - Collapse multiple spaces
 */
export function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_\-\.]+/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ─────────────────────────────────────────────────────────────
// LEVENSHTEIN DISTANCE (native — no npm package required)
// ─────────────────────────────────────────────────────────────

function levenshteinDistance(a: string, b: string): number {
  const la = a.length;
  const lb = b.length;
  const dp: number[][] = Array.from({ length: la + 1 }, (_, i) =>
    Array.from({ length: lb + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );

  for (let i = 1; i <= la; i++) {
    for (let j = 1; j <= lb; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }

  return dp[la][lb];
}

/**
 * Compute similarity score between two strings as a ratio 0–1.
 * 1.0 = identical, 0.0 = completely different.
 */
export function similarity(a: string, b: string): number {
  if (a === b) return 1.0;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1.0;
  const dist = levenshteinDistance(a, b);
  return 1 - dist / maxLen;
}

// ─────────────────────────────────────────────────────────────
// FUZZY MATCH AGAINST ALL INVENTORY FIELDS
// ─────────────────────────────────────────────────────────────

/**
 * Compare a normalized header against all canonical field names
 * and return ranked candidates.
 */
function fuzzyMatchField(normalized: string): Array<{ field: InventoryField; score: number }> {
  return ALL_INVENTORY_FIELDS
    .map((field) => {
      // Compare against field name itself and its label
      const fieldScore = similarity(normalized, field);
      const labelScore = similarity(normalized, normalizeHeader(FIELD_LABELS[field]));
      return { field, score: Math.max(fieldScore, labelScore) };
    })
    .sort((a, b) => b.score - a.score);
}

// ─────────────────────────────────────────────────────────────
// MAIN MAPPING ENGINE
// ─────────────────────────────────────────────────────────────

/** Thresholds matching the requirements */
const AUTO_THRESHOLD = 0.90;   // ≥ 90% → auto-map
const SUGGEST_THRESHOLD = 0.80; // 80–89% → suggest, user confirms

/**
 * Map a single raw column header to an inventory field.
 */
export function mapColumn(rawHeader: string): ColumnMapping {
  const normalized = normalizeHeader(rawHeader);

  // 1. EXACT MATCH against canonical field names
  if (ALL_INVENTORY_FIELDS.includes(normalized as InventoryField)) {
    return {
      rawHeader,
      normalizedHeader: normalized,
      mappedTo: normalized as InventoryField,
      confidence: 'exact',
      score: 1.0,
      suggestions: [],
    };
  }

  // 2. SYNONYM DICTIONARY MATCH
  if (SYNONYM_MAP[normalized]) {
    return {
      rawHeader,
      normalizedHeader: normalized,
      mappedTo: SYNONYM_MAP[normalized],
      confidence: 'synonym',
      score: 1.0,
      suggestions: [],
    };
  }

  // 3. FUZZY MATCH
  const candidates = fuzzyMatchField(normalized);
  const best = candidates[0];
  const suggestions = candidates.slice(0, 5); // top 5 for the dropdown

  if (best.score >= AUTO_THRESHOLD) {
    return {
      rawHeader,
      normalizedHeader: normalized,
      mappedTo: best.field,
      confidence: 'fuzzy-auto',
      score: best.score,
      suggestions,
    };
  }

  if (best.score >= SUGGEST_THRESHOLD) {
    return {
      rawHeader,
      normalizedHeader: normalized,
      mappedTo: best.field,      // pre-selected suggestion, user can override
      confidence: 'fuzzy-suggest',
      score: best.score,
      suggestions,
    };
  }

  // 4. UNMAPPED — below threshold, user must select manually
  return {
    rawHeader,
    normalizedHeader: normalized,
    mappedTo: null,
    confidence: 'unmapped',
    score: best.score,
    suggestions,
  };
}

/**
 * Map all column headers from an uploaded file.
 */
export function mapAllColumns(rawHeaders: string[]): MappingResult {
  const mappings = rawHeaders.map(mapColumn);

  return {
    mappings,
    autoMappedHeaders: mappings
      .filter(m => m.confidence === 'exact' || m.confidence === 'synonym' || m.confidence === 'fuzzy-auto')
      .map(m => m.rawHeader),
    suggestHeaders: mappings
      .filter(m => m.confidence === 'fuzzy-suggest')
      .map(m => m.rawHeader),
    unmappedHeaders: mappings
      .filter(m => m.confidence === 'unmapped')
      .map(m => m.rawHeader),
  };
}

// ─────────────────────────────────────────────────────────────
// VALIDATION
// ─────────────────────────────────────────────────────────────

export interface ValidationError {
  rowIndex: number;         // 1-based row number in the original file
  field: string;
  message: string;
}

export interface ParsedRow {
  [key: string]: string | number | null;
}

/**
 * Validate parsed rows against mapped columns.
 * Returns validation errors and the list of duplicate row indices.
 */
export function validateRows(
  rows: ParsedRow[],
  mappings: ColumnMapping[]
): { errors: ValidationError[]; duplicateIndices: Set<number> } {
  const errors: ValidationError[] = [];
  const descriptionsSeen = new Map<string, number>(); // desc → first row index
  const duplicateIndices = new Set<number>();

  // Build a raw→field map for fast lookup
  const rawToField = new Map<string, InventoryField>();
  for (const m of mappings) {
    if (m.mappedTo) rawToField.set(m.rawHeader, m.mappedTo);
  }

  rows.forEach((row, idx) => {
    const rowNum = idx + 2; // Row 1 is header, data starts at row 2

    // Mandatory field checks
    for (const mandatory of MANDATORY_FIELDS) {
      const entry = [...rawToField.entries()].find(([, f]) => f === mandatory);
      if (!entry) continue; // Not mapped → caught in UI before this runs
      const rawKey = entry[0];
      const val = row[rawKey];
      if (val === null || val === undefined || String(val).trim() === '') {
        errors.push({
          rowIndex: rowNum,
          field: FIELD_LABELS[mandatory],
          message: `Row ${rowNum}: "${FIELD_LABELS[mandatory]}" is required but empty.`,
        });
      }
    }

    // Numeric checks for price and stock
    const priceEntry = [...rawToField.entries()].find(([, f]) => f === 'price');
    if (priceEntry) {
      const val = parseFloat(String(row[priceEntry[0]] ?? ''));
      if (isNaN(val) || val < 0) {
        errors.push({ rowIndex: rowNum, field: 'Price', message: `Row ${rowNum}: "Price" must be a positive number (got "${row[priceEntry[0]]}").` });
      }
    }

    const stockEntry = [...rawToField.entries()].find(([, f]) => f === 'stock');
    if (stockEntry) {
      const val = parseInt(String(row[stockEntry[0]] ?? ''));
      if (isNaN(val) || val < 0) {
        errors.push({ rowIndex: rowNum, field: 'Stock', message: `Row ${rowNum}: "Stock" must be a non-negative integer (got "${row[stockEntry[0]]}").` });
      }
    }

    // Duplicate detection via description
    const descEntry = [...rawToField.entries()].find(([, f]) => f === 'description');
    if (descEntry) {
      const desc = String(row[descEntry[0]] ?? '').trim().toLowerCase();
      if (desc) {
        if (descriptionsSeen.has(desc)) {
          duplicateIndices.add(idx);
          duplicateIndices.add(descriptionsSeen.get(desc)!);
        } else {
          descriptionsSeen.set(desc, idx);
        }
      }
    }
  });

  return { errors, duplicateIndices };
}

/**
 * Check if all mandatory fields are covered by the current mappings.
 * Returns a list of any mandatory fields that are still unmapped.
 */
export function getMissingMandatoryFields(mappings: ColumnMapping[]): InventoryField[] {
  const mappedFields = new Set(mappings.filter(m => m.mappedTo).map(m => m.mappedTo!));
  return MANDATORY_FIELDS.filter(f => !mappedFields.has(f));
}
