import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Upload, ChevronRight, ChevronLeft, CheckCircle2, XCircle, AlertTriangle,
  Info, FileSpreadsheet, ArrowRight, Loader2, Download, RefreshCcw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

import { parseFile, validateFileBeforeParse, type RawFileData } from '@/lib/csvParser';
import {
  mapAllColumns, validateRows, getMissingMandatoryFields,
  ALL_INVENTORY_FIELDS, FIELD_LABELS, MANDATORY_FIELDS,
  type ColumnMapping, type InventoryField, type ValidationError,
} from '@/lib/columnMapping';

// ─────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────

type WizardStep = 'upload' | 'mapping' | 'preview' | 'importing' | 'summary';

interface ImportSummary {
  imported: number;
  updated: number;
  failed: Array<{ rowIndex: number; error: string }>;
  total: number;
}

interface BulkUploadWizardProps {
  open: boolean;
  onClose: () => void;
  categories: Array<{ id: string; name: string; slug: string }> | undefined;
}

// ─────────────────────────────────────────────────────────────
// CONFIDENCE BADGE COLOURS
// ─────────────────────────────────────────────────────────────

function ConfidenceBadge({ confidence, score }: { confidence: ColumnMapping['confidence']; score: number }) {
  switch (confidence) {
    case 'exact':
    case 'synonym':
      return <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300">✓ Exact</Badge>;
    case 'fuzzy-auto':
      return <Badge className="bg-blue-100 text-blue-800 border-blue-300">✓ Auto ({(score * 100).toFixed(0)}%)</Badge>;
    case 'fuzzy-suggest':
      return <Badge className="bg-amber-100 text-amber-800 border-amber-300">⚠ Suggested ({(score * 100).toFixed(0)}%)</Badge>;
    case 'unmapped':
      return <Badge className="bg-red-100 text-red-800 border-red-300">✗ Unmapped</Badge>;
  }
}

// ─────────────────────────────────────────────────────────────
// CSV TEMPLATE DOWNLOAD
// ─────────────────────────────────────────────────────────────

function downloadTemplate() {
  const headers = ['name', 'brand', 'model', 'ram', 'rom', 'category', 'description', 'price', 'original_price', 'stock', 'image_url', 'rating', 'reviews_count'];
  const example = ['HP EliteBook 840', 'HP', '840 G8', '16GB', '512GB', 'Laptops', 'Business laptop', '75000', '85000', '10', '', '4.5', '12'];
  const csv = [headers.join(','), example.join(',')].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'inventory_template.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// ─────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────

export default function BulkUploadWizard({ open, onClose, categories }: BulkUploadWizardProps) {
  const queryClient = useQueryClient();

  // Wizard state
  const [step, setStep] = useState<WizardStep>('upload');
  const [isDragging, setIsDragging] = useState(false);
  const [fileData, setFileData] = useState<RawFileData | null>(null);
  const [fileName, setFileName] = useState('');
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [validationErrors, setValidationErrors] = useState<ValidationError[]>([]);
  const [duplicateIndices, setDuplicateIndices] = useState<Set<number>>(new Set());
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const [parseError, setParseError] = useState<string | null>(null);

  // ─── Helpers ───────────────────────────────────────────────

  const resetWizard = () => {
    setStep('upload');
    setFileData(null);
    setFileName('');
    setMappings([]);
    setValidationErrors([]);
    setDuplicateIndices(new Set());
    setImportSummary(null);
    setImportProgress({ current: 0, total: 0 });
    setParseError(null);
    setIsDragging(false);
  };

  const handleClose = () => {
    resetWizard();
    onClose();
  };

  // ─── Step 1: File Upload ────────────────────────────────────

  const processFile = useCallback(async (file: File) => {
    setParseError(null);

    const validation = validateFileBeforeParse(file);
    if (!validation.ok) {
      setParseError(validation.error || 'Invalid file.');
      return;
    }

    try {
      const data = await parseFile(file);
      setFileData(data);
      setFileName(file.name);

      // Auto-run mapping engine
      const result = mapAllColumns(data.headers);
      setMappings(result.mappings);
      setStep('mapping');
    } catch (e: any) {
      setParseError(e?.message || 'Failed to parse file.');
    }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const onFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  // ─── Step 2: Mapping ───────────────────────────────────────

  const updateMapping = (rawHeader: string, newField: InventoryField | 'none') => {
    setMappings(prev => prev.map(m =>
      m.rawHeader === rawHeader
        ? { ...m, mappedTo: newField === 'none' ? null : newField, confidence: 'exact' }
        : m
    ));
  };

  const missingMandatory = getMissingMandatoryFields(mappings);

  const proceedToPreview = () => {
    if (!fileData) return;
    const { errors, duplicateIndices: dups } = validateRows(fileData.rows, mappings);
    setValidationErrors(errors);
    setDuplicateIndices(dups);
    setStep('preview');
  };

  // ─── Step 3: Import ────────────────────────────────────────

  const runImport = async () => {
    if (!fileData) return;
    setStep('importing');

    const rawToField = new Map<string, InventoryField>();
    for (const m of mappings) {
      if (m.mappedTo) rawToField.set(m.rawHeader, m.mappedTo);
    }

    const catMap: Record<string, string> = {};
    categories?.forEach(c => {
      catMap[c.name.toLowerCase()] = c.id;
      catMap[c.slug.toLowerCase()] = c.id;
    });

    const summary: ImportSummary = { imported: 0, updated: 0, failed: [], total: fileData.rows.length };
    setImportProgress({ current: 0, total: fileData.rows.length });

    for (let i = 0; i < fileData.rows.length; i++) {
      const row = fileData.rows[i];

      const getValue = (field: InventoryField): string => {
        const entry = [...rawToField.entries()].find(([, f]) => f === field);
        return entry ? String(row[entry[0]] ?? '').trim() : '';
      };

      const categoryRaw = getValue('category').toLowerCase();
      const catId = catMap[categoryRaw] || (categories?.[0]?.id ?? null);

      const price = parseFloat(getValue('price'));
      const originalPrice = parseFloat(getValue('original_price')) || null;
      const discountPercent = parseFloat(getValue('discount_percent')) || 0;
      const stock = parseInt(getValue('stock')) || 0;
      const rating = parseFloat(getValue('rating')) || 0;
      const reviewsCount = parseInt(getValue('reviews_count')) || 0;

      if (isNaN(price)) {
        summary.failed.push({ rowIndex: i + 2, error: `Row ${i + 2}: Invalid price "${getValue('price')}"` });
        setImportProgress(p => ({ ...p, current: i + 1 }));
        continue;
      }

      try {
        const { error } = await supabase.rpc('upsert_product_by_desc', {
          p_name: getValue('name') || 'Unnamed Product',
          p_brand: getValue('brand') || 'Generic',
          p_model: getValue('model') || null,
          p_ram: getValue('ram') || null,
          p_rom: getValue('rom') || null,
          p_category_id: catId,
          p_description: getValue('description') || '',
          p_price: price,
          p_original_price: originalPrice,
          p_discount_percent: discountPercent,
          p_stock: stock,
          p_image_url: getValue('image_url') || null,
          p_rating: rating,
          p_reviews_count: reviewsCount,
        });

        if (error) throw error;

        if (duplicateIndices.has(i)) {
          summary.updated++;
        } else {
          summary.imported++;
        }
      } catch (err: any) {
        summary.failed.push({ rowIndex: i + 2, error: `Row ${i + 2}: ${err?.message || 'Unknown error'}` });
      }

      setImportProgress(p => ({ ...p, current: i + 1 }));
    }

    setImportSummary(summary);
    queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    setStep('summary');

    if (summary.failed.length === 0) {
      toast.success(`Import complete! ${summary.imported} new, ${summary.updated} updated.`);
    } else {
      toast.warning(`Import done with ${summary.failed.length} error(s). See summary.`);
    }
  };

  // ─────────────────────────────────────────────────────────────
  // RENDER
  // ─────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto p-0">
        {/* Header */}
        <div className="bg-gradient-to-r from-accent/90 to-accent px-6 py-4 text-white rounded-t-lg">
          <DialogHeader>
            <DialogTitle className="text-white font-display text-xl flex items-center gap-3">
              <FileSpreadsheet className="h-6 w-6" />
              Bulk Inventory Upload
            </DialogTitle>
          </DialogHeader>
          {/* Step indicators */}
          <div className="flex items-center gap-2 mt-3 text-sm font-medium">
            {(['upload', 'mapping', 'preview', 'summary'] as const).map((s, idx) => {
              const labels = ['Upload', 'Map Columns', 'Preview', 'Summary'];
              const stepOrder = ['upload', 'mapping', 'preview', 'importing', 'summary'];
              const currentIdx = stepOrder.indexOf(step);
              const sIdx = stepOrder.indexOf(s);
              const isDone = currentIdx > sIdx;
              const isActive = step === s || (s === 'summary' && step === 'importing');
              return (
                <div key={s} className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${isDone ? 'bg-white text-accent' : isActive ? 'bg-white/30 border-2 border-white text-white' : 'bg-white/15 text-white/60'}`}>
                    {isDone ? '✓' : idx + 1}
                  </div>
                  <span className={isActive ? 'text-white' : 'text-white/60'}>{labels[idx]}</span>
                  {idx < 3 && <ChevronRight className="h-4 w-4 text-white/40" />}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-6">
          <AnimatePresence mode="wait">

            {/* ══════════════════════════════════════════ STEP 1: UPLOAD */}
            {step === 'upload' && (
              <motion.div key="upload" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6">
                <div
                  onDrop={onDrop}
                  onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all cursor-pointer ${isDragging ? 'border-accent bg-accent/5 scale-[1.01]' : 'border-border hover:border-accent/50 hover:bg-muted/30'}`}
                  onClick={() => document.getElementById('bulk-file-input')?.click()}
                >
                  <input id="bulk-file-input" type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={onFileInput} />
                  <Upload className={`h-12 w-12 mx-auto mb-4 transition-colors ${isDragging ? 'text-accent' : 'text-muted-foreground/40'}`} />
                  <p className="text-xl font-display font-semibold text-foreground mb-1">Drag & drop your file here</p>
                  <p className="text-muted-foreground text-sm mb-4">or click to browse — supports .csv and .xlsx files (max 10 MB)</p>
                  <Button variant="outline" className="gap-2" onClick={e => { e.stopPropagation(); document.getElementById('bulk-file-input')?.click(); }}>
                    <Upload className="h-4 w-4" /> Browse File
                  </Button>
                </div>

                {parseError && (
                  <div className="flex items-start gap-3 p-4 bg-destructive/10 border border-destructive/30 rounded-xl text-destructive">
                    <XCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
                    <p className="text-sm font-medium">{parseError}</p>
                  </div>
                )}

                <div className="flex items-center justify-between p-4 bg-muted/30 border border-border rounded-xl">
                  <div className="flex items-center gap-3">
                    <Info className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">Need a template?</p>
                      <p className="text-xs text-muted-foreground">Download a sample CSV with all supported column names.</p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" className="gap-2" onClick={downloadTemplate}>
                    <Download className="h-4 w-4" /> Download Template
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════ STEP 2: MAPPING */}
            {step === 'mapping' && (
              <motion.div key="mapping" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-foreground">File: <span className="text-accent">{fileName}</span></p>
                    <p className="text-xs text-muted-foreground mt-0.5">{fileData?.totalRows} data rows · {mappings.length} columns detected</p>
                  </div>
                  <div className="flex gap-2 text-xs">
                    <span className="px-2 py-1 bg-emerald-100 text-emerald-800 rounded-md font-semibold">{mappings.filter(m => m.confidence === 'exact' || m.confidence === 'synonym' || m.confidence === 'fuzzy-auto').length} Auto</span>
                    <span className="px-2 py-1 bg-amber-100 text-amber-800 rounded-md font-semibold">{mappings.filter(m => m.confidence === 'fuzzy-suggest').length} Suggested</span>
                    <span className="px-2 py-1 bg-red-100 text-red-800 rounded-md font-semibold">{mappings.filter(m => m.confidence === 'unmapped').length} Unmapped</span>
                  </div>
                </div>

                {missingMandatory.length > 0 && (
                  <div className="flex items-start gap-3 p-3 bg-destructive/10 border border-destructive/30 rounded-xl">
                    <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0 mt-0.5" />
                    <div className="text-sm">
                      <p className="font-semibold text-destructive">Mandatory fields not mapped:</p>
                      <p className="text-destructive/80">{missingMandatory.map(f => FIELD_LABELS[f]).join(', ')}</p>
                    </div>
                  </div>
                )}

                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-muted/50 border-b border-border">
                        <th className="text-left p-3 font-semibold text-foreground w-1/3">Your Column Header</th>
                        <th className="text-left p-3 font-semibold text-foreground w-1/4">Status</th>
                        <th className="text-left p-3 font-semibold text-foreground">Maps To</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mappings.map((m) => {
                        const isMandatoryTarget = m.mappedTo && MANDATORY_FIELDS.includes(m.mappedTo);
                        return (
                          <tr key={m.rawHeader} className={`border-b border-border/50 ${m.confidence === 'unmapped' ? 'bg-red-50/40' : m.confidence === 'fuzzy-suggest' ? 'bg-amber-50/40' : ''}`}>
                            <td className="p-3">
                              <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded">{m.rawHeader}</span>
                              {isMandatoryTarget && <span className="ml-2 text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-bold uppercase">Required</span>}
                            </td>
                            <td className="p-3">
                              <ConfidenceBadge confidence={m.confidence} score={m.score} />
                            </td>
                            <td className="p-3">
                              <Select
                                value={m.mappedTo ?? 'none'}
                                onValueChange={(v) => updateMapping(m.rawHeader, v as InventoryField | 'none')}
                              >
                                <SelectTrigger className={`h-8 text-xs w-48 ${m.confidence === 'unmapped' ? 'border-red-400' : m.confidence === 'fuzzy-suggest' ? 'border-amber-400' : 'border-emerald-400'}`}>
                                  <SelectValue placeholder="Select field..." />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none"><span className="text-muted-foreground italic">— Skip this column —</span></SelectItem>
                                  {ALL_INVENTORY_FIELDS.map(f => (
                                    <SelectItem key={f} value={f}>
                                      {FIELD_LABELS[f]}
                                      {MANDATORY_FIELDS.includes(f) && ' *'}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button variant="ghost" className="gap-2" onClick={() => setStep('upload')}>
                    <ChevronLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button
                    className="gap-2 bg-accent text-accent-foreground"
                    disabled={missingMandatory.length > 0}
                    onClick={proceedToPreview}
                  >
                    Next: Preview <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════ STEP 3: PREVIEW */}
            {step === 'preview' && fileData && (
              <motion.div key="preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {[
                    { label: 'Total Rows', value: fileData.totalRows, color: 'text-foreground', bg: 'bg-muted/30' },
                    { label: 'Mapped Columns', value: mappings.filter(m => m.mappedTo).length, color: 'text-emerald-700', bg: 'bg-emerald-50' },
                    { label: 'Duplicate Rows', value: duplicateIndices.size, color: 'text-amber-700', bg: 'bg-amber-50' },
                    { label: 'Validation Errors', value: validationErrors.length, color: 'text-red-700', bg: 'bg-red-50' },
                  ].map(card => (
                    <div key={card.label} className={`${card.bg} border border-border rounded-xl p-4 text-center`}>
                      <p className={`text-2xl font-bold font-display ${card.color}`}>{card.value}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{card.label}</p>
                    </div>
                  ))}
                </div>

                {/* Validation Errors */}
                {validationErrors.length > 0 && (
                  <div className="border border-destructive/30 rounded-xl overflow-hidden">
                    <div className="flex items-center gap-2 bg-destructive/10 px-4 py-2 border-b border-destructive/20">
                      <XCircle className="h-4 w-4 text-destructive" />
                      <span className="text-sm font-semibold text-destructive">{validationErrors.length} Validation Error{validationErrors.length > 1 ? 's' : ''}</span>
                    </div>
                    <div className="max-h-32 overflow-y-auto divide-y divide-border/50">
                      {validationErrors.map((err, i) => (
                        <div key={i} className="px-4 py-2 text-xs text-foreground bg-background flex items-start gap-2">
                          <span className="text-destructive font-semibold shrink-0">Row {err.rowIndex}</span>
                          <span className="text-muted-foreground">{err.message}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Data Preview Table */}
                <div>
                  <p className="text-sm font-semibold text-foreground mb-2">Data Preview (first 10 rows)</p>
                  <div className="border border-border rounded-xl overflow-auto max-h-64">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-muted/80">
                        <tr>
                          {mappings.filter(m => m.mappedTo).map(m => (
                            <th key={m.rawHeader} className="p-2 text-left font-semibold whitespace-nowrap border-b border-border">
                              {FIELD_LABELS[m.mappedTo!]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {fileData.rows.slice(0, 10).map((row, i) => (
                          <tr key={i} className={`border-b border-border/50 ${validationErrors.some(e => e.rowIndex === i + 2) ? 'bg-red-50/50' : duplicateIndices.has(i) ? 'bg-amber-50/50' : ''}`}>
                            {mappings.filter(m => m.mappedTo).map(m => (
                              <td key={m.rawHeader} className="p-2 text-muted-foreground max-w-[120px] truncate">{String(row[m.rawHeader] ?? '')}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2">
                  <Button variant="ghost" className="gap-2" onClick={() => setStep('mapping')}>
                    <ChevronLeft className="h-4 w-4" /> Back
                  </Button>
                  <Button className="gap-2 bg-accent text-accent-foreground" onClick={runImport}>
                    Confirm & Import <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════ IMPORTING PROGRESS */}
            {step === 'importing' && (
              <motion.div key="importing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center justify-center py-16 space-y-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full border-4 border-accent/20" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="h-10 w-10 text-accent animate-spin" />
                  </div>
                </div>
                <div className="text-center space-y-2">
                  <p className="text-xl font-display font-semibold text-foreground">Importing inventory...</p>
                  <p className="text-sm text-muted-foreground">Processing row {importProgress.current} of {importProgress.total}</p>
                </div>
                <div className="w-full max-w-sm">
                  <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                    <span>Progress</span>
                    <span>{importProgress.total > 0 ? Math.round((importProgress.current / importProgress.total) * 100) : 0}%</span>
                  </div>
                  <div className="h-2.5 bg-muted rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-accent rounded-full"
                      animate={{ width: `${importProgress.total > 0 ? (importProgress.current / importProgress.total) * 100 : 0}%` }}
                      transition={{ duration: 0.2 }}
                    />
                  </div>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════ STEP 4: SUMMARY */}
            {step === 'summary' && importSummary && (
              <motion.div key="summary" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
                <div className={`flex items-center gap-3 p-4 rounded-xl border-2 ${importSummary.failed.length === 0 ? 'bg-emerald-50 border-emerald-300' : 'bg-amber-50 border-amber-300'}`}>
                  {importSummary.failed.length === 0
                    ? <CheckCircle2 className="h-8 w-8 text-emerald-600 flex-shrink-0" />
                    : <AlertTriangle className="h-8 w-8 text-amber-600 flex-shrink-0" />
                  }
                  <div>
                    <p className={`text-lg font-bold font-display ${importSummary.failed.length === 0 ? 'text-emerald-800' : 'text-amber-800'}`}>
                      {importSummary.failed.length === 0 ? 'Import Successful!' : 'Import Completed with Warnings'}
                    </p>
                    <p className="text-sm text-muted-foreground">Processed {importSummary.total} rows</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto mb-2" />
                    <p className="text-2xl font-bold font-display text-emerald-800">{importSummary.imported}</p>
                    <p className="text-xs text-emerald-700 font-semibold">New Products</p>
                  </div>
                  <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-center">
                    <RefreshCcw className="h-6 w-6 text-blue-600 mx-auto mb-2" />
                    <p className="text-2xl font-bold font-display text-blue-800">{importSummary.updated}</p>
                    <p className="text-xs text-blue-700 font-semibold">Stock Updated</p>
                  </div>
                  <div className={`${importSummary.failed.length > 0 ? 'bg-red-50 border-red-200' : 'bg-muted/30 border-border'} border rounded-xl p-4 text-center`}>
                    <XCircle className={`h-6 w-6 mx-auto mb-2 ${importSummary.failed.length > 0 ? 'text-red-600' : 'text-muted-foreground/30'}`} />
                    <p className={`text-2xl font-bold font-display ${importSummary.failed.length > 0 ? 'text-red-800' : 'text-muted-foreground'}`}>{importSummary.failed.length}</p>
                    <p className={`text-xs font-semibold ${importSummary.failed.length > 0 ? 'text-red-700' : 'text-muted-foreground'}`}>Failed</p>
                  </div>
                </div>

                {importSummary.failed.length > 0 && (
                  <div className="border border-destructive/30 rounded-xl overflow-hidden">
                    <div className="px-4 py-2 bg-destructive/10 border-b border-destructive/20 text-sm font-semibold text-destructive">Failed Rows</div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-border/50">
                      {importSummary.failed.map((f, i) => (
                        <div key={i} className="px-4 py-2 text-xs flex gap-3">
                          <span className="text-destructive font-semibold shrink-0">Row {f.rowIndex}</span>
                          <span className="text-muted-foreground">{f.error}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center pt-2">
                  <Button variant="ghost" onClick={resetWizard} className="gap-2">
                    <RefreshCcw className="h-4 w-4" /> Upload Another File
                  </Button>
                  <Button className="bg-accent text-accent-foreground" onClick={handleClose}>
                    Done
                  </Button>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}
