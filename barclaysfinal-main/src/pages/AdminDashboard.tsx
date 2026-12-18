import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import Layout from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Pencil, Trash2, Package, ShoppingBag, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { useState, useEffect, useRef, useCallback } from "react";
import { Link, Navigate } from "react-router-dom";
import BulkUploadWizard from "@/components/BulkUploadWizard";

interface ProductForm {
  name: string; brand: string; model: string; ram: string; rom: string; category_id: string; description: string;
  price: string; original_price: string; discount_percent: string;
  stock: string; image_url: string; rating: string; reviews_count: string;
}

const emptyForm: ProductForm = { name: "", brand: "", model: "", ram: "", rom: "", category_id: "", description: "", price: "", original_price: "", discount_percent: "", stock: "", image_url: "", rating: "", reviews_count: "" };

const BRANDS = [
  "HP", "Dell", "Samsung", "Apple", "Lenovo", "ASUS", "Acer", "MSI",
  "Razer", "Microsoft", "Sony", "LG", "OnePlus", "Xiaomi", "Realme",
  "Vivo", "OPPO", "Google", "Motorola", "Nothing", "Alienware", "Gigabyte"
].sort();

const AdminDashboard = () => {
  const { user, isAdminUser, loading } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [metricFilter, setMetricFilter] = useState<"all" | "added" | "edited" | "deleted">("all");
  const [deletedTodayCount, setDeletedTodayCount] = useState(0);
  const [deletedItems, setDeletedItems] = useState<{ name: string, brand: string, price: number }[]>([]);
  const [sessionEdits, setSessionEdits] = useState(0);
  const [sessionEditedIds, setSessionEditedIds] = useState<string[]>([]);
  const [quickEditId, setQuickEditId] = useState<string | null>(null);
  const [quickPrice, setQuickPrice] = useState<string>("");
  const [orderFilter, setOrderFilter] = useState<"all" | "today" | "month">("all");
  const [customBrand, setCustomBrand] = useState(false);

  // Enterprise Bulk Upload Wizard
  const [bulkWizardOpen, setBulkWizardOpen] = useState(false);

  // Description-based auto-fill
  const [descMatch, setDescMatch] = useState<any | null>(null);
  const [descMatchLoading, setDescMatchLoading] = useState(false);
  const descDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleDescriptionChange = useCallback((value: string) => {
    setForm(prev => ({ ...prev, description: value }));
    setDescMatch(null);
    if (descDebounceRef.current) clearTimeout(descDebounceRef.current);
    if (value.trim().length < 5) return; // don't search for very short strings
    descDebounceRef.current = setTimeout(async () => {
      setDescMatchLoading(true);
      try {
        const { data } = await supabase
          .from('products')
          .select('*, categories(name, slug)')
          .ilike('description', `%${value.trim()}%`)
          .limit(1)
          .maybeSingle();
        if (data) setDescMatch(data);
      } catch { }
      finally { setDescMatchLoading(false); }
    }, 600);
  }, []);

  const applyDescMatch = useCallback((match: any) => {
    setForm({
      name: match.name || '',
      brand: match.brand || '',
      model: match.model || match.specifications?.model || '',
      ram: match.ram || match.specifications?.ram || '',
      rom: match.rom || match.specifications?.rom || '',
      category_id: match.category_id || '',
      description: match.description || '',
      price: match.price != null ? String(match.price) : '',
      original_price: match.original_price != null ? String(match.original_price) : '',
      discount_percent: match.discount_percent != null ? String(match.discount_percent) : '',
      stock: match.stock != null ? String(match.stock) : '',
      image_url: match.image_url || '',
      rating: match.rating != null ? String(match.rating) : '',
      reviews_count: match.reviews_count != null ? String(match.reviews_count) : '',
    });
    setDescMatch(null);
    if (BRANDS.includes(match.brand)) setCustomBrand(false);
    else setCustomBrand(true);
    toast.success(`Auto-filled from "${match.name}"`);
  }, []);


  useEffect(() => {
    const saved = localStorage.getItem("admin_deleted_today");
    if (saved) {
      const { date, count, items } = JSON.parse(saved);
      if (date === new Date().toDateString()) {
        setDeletedTodayCount(count);
        setDeletedItems(items || []);
      }
    }
  }, []);

  const incrementDelete = (item?: any) => {
    const newCount = deletedTodayCount + 1;
    const newItem = item ? { name: item.name, brand: item.brand, price: item.price } : null;
    const newItems = newItem ? [...deletedItems, newItem] : deletedItems;

    setDeletedTodayCount(newCount);
    setDeletedItems(newItems);
    localStorage.setItem("admin_deleted_today", JSON.stringify({
      date: new Date().toDateString(),
      count: newCount,
      items: newItems
    }));
  };

  const { data: categories, isLoading: isCategoriesLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*");
      return (data || []).map((c) => ({
        ...c,
        name: c.name === "Desktops" ? "Accessories" : c.name,
      }));
    },
  });

  const { data: products, isLoading } = useQuery({
    queryKey: ["admin-products"],
    queryFn: async () => {
      const { data } = await supabase.from("products").select("*, categories(name, slug)").order("created_at", { ascending: false });
      return data || [];
    },
  });

  const fixCategories = async () => {
    try {
      const { error } = await supabase
        .from("categories")
        .update({ name: "Accessories", slug: "accessories" })
        .eq("slug", "desktops");

      if (error) throw error;
      toast.success("Categories synchronized successfully!");
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
    } catch (err: any) {
      console.error("Fix categories error:", err);
      toast.error("Failed to sync categories: " + err.message);
    }
  };

  const { data: orders } = useQuery({
    queryKey: ["admin-orders"],
    queryFn: async () => { const { data } = await supabase.from("orders").select("*").order("created_at", { ascending: false }); return data || []; },
  });

  const today = new Date().toDateString();
  const addedTodayCount = products?.filter(p => new Date(p.created_at).toDateString() === today).length || 0;
  // Combine real-time DB edits with session tracking for immediate feedback
  const dbEditedCount = products?.filter(p => {
    if (!p.updated_at) return false;
    const updateDate = new Date(p.updated_at);
    const createDate = new Date(p.created_at);
    return updateDate.toDateString() === today && Math.abs(updateDate.getTime() - createDate.getTime()) > 1000;
  }).length || 0;
  const editedTodayCount = Math.max(dbEditedCount, sessionEdits);

  const scrollToSection = () => {
    const el = document.getElementById("inventory-section");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const scrollToOrders = () => {
    const el = document.getElementById("orders-section");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleShowAddedToday = () => {
    setMetricFilter("added");
    setTimeout(scrollToSection, 0);
  };
  const handleShowEditedToday = () => {
    setMetricFilter("edited");
    setTimeout(scrollToSection, 0);
  };
  const handleShowDeletedToday = () => {
    setMetricFilter("deleted");
    setTimeout(scrollToSection, 0);
  };
  const handleShowTotalProducts = () => {
    setMetricFilter("all");
    setTimeout(scrollToSection, 0);
  };
  const handleShowOrdersToday = () => {
    setOrderFilter("today");
    setTimeout(scrollToOrders, 0);
  };
  const handleShowOrdersMonth = () => {
    setOrderFilter("month");
    setTimeout(scrollToOrders, 0);
  };
  const handleShowOrdersAll = () => {
    setOrderFilter("all");
    setTimeout(scrollToOrders, 0);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
        throw new Error("Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env");
      }
      const validCategoryId = categories?.some((c) => c.id === form.category_id) ? form.category_id : null;
      const ratingNum = form.rating ? Math.max(0, Math.min(5, parseFloat(form.rating))) : 0;
      const reviewsNum = form.reviews_count ? Math.max(0, parseInt(form.reviews_count)) : 0;
      const payloadBase = {
        name: form.name,
        brand: form.brand,
        model: form.model || null,
        ram: form.ram || null,
        rom: form.rom || null,
        category_id: validCategoryId,
        description: form.description,
        price: parseFloat(form.price) || 0,
        original_price: form.original_price ? parseFloat(form.original_price) : null,
        discount_percent: form.discount_percent ? parseFloat(form.discount_percent) : 0,
        stock: parseInt(form.stock) || 0,
        image_url: form.image_url || null,
        rating: ratingNum,
        reviews_count: reviewsNum,
      };
      const specs = {
        ...(form.model ? { model: form.model } : {}),
        ...(form.ram ? { ram: form.ram } : {}),
        ...(form.rom ? { rom: form.rom } : {}),
      };
      const payloadWithSpecs = { ...payloadBase, specifications: specs };

      if (editingId) {
        // Try flat columns first (per user's latest SQL)
        const { error } = await supabase.from("products").update(payloadBase).eq("id", editingId);
        if (error) {
          // Fallback to specifications JSONB if flat columns fail
          const { error: specErr } = await supabase.from("products").update(payloadWithSpecs).eq("id", editingId);
          if (specErr) throw specErr;
        }
      } else {
        // Call the upsert function in Postgres
        const { error } = await supabase.rpc("upsert_product_by_desc", {
          p_name: payloadBase.name,
          p_brand: payloadBase.brand,
          p_model: payloadBase.model,
          p_ram: payloadBase.ram,
          p_rom: payloadBase.rom,
          p_category_id: payloadBase.category_id,
          p_description: payloadBase.description,
          p_price: payloadBase.price,
          p_original_price: payloadBase.original_price,
          p_discount_percent: payloadBase.discount_percent,
          p_stock: payloadBase.stock,
          p_image_url: payloadBase.image_url,
          p_rating: payloadBase.rating,
          p_reviews_count: payloadBase.reviews_count
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.success(editingId ? "Product updated!" : "Product added!");
      if (editingId) {
        setSessionEdits(s => s + 1);
        setSessionEditedIds(ids => Array.from(new Set([...ids, editingId])));
      }
      setDialogOpen(false); setForm(emptyForm); setEditingId(null);
    },
    onError: (e: any) => {
      const msg = e?.message || "Failed to save product";
      const details = e?.details || e?.hint || "";
      toast.error(details ? `${msg} — ${details}` : msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const productToDelete = products?.find(p => p.id === id);
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
      return productToDelete;
    },
    onSuccess: (deletedProduct) => {
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      toast.success("Product deleted");
      incrementDelete(deletedProduct);
    },
  });

  const handleBulkCSVUpload = async () => {
    if (!bulkFile) {
      toast.error("Please select a CSV file first");
      return;
    }

    setBulkUploading(true);
    setBulkProgress({ current: 0, total: 0 });

    try {
      const text = await bulkFile.text();
      // Simple CSV parser
      const lines = text.split("\n");
      if (lines.length <= 1) {
        throw new Error("CSV file is empty or has no header row");
      }

      // Read header row
      const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/^["']|["']$/g, ""));
      const rawRows = [];

      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const row: string[] = [];
        let insideQuote = false;
        let entry = "";
        for (let j = 0; j < line.length; j++) {
          const char = line[j];
          if (char === '"' || char === "'") {
            insideQuote = !insideQuote;
          } else if (char === ',' && !insideQuote) {
            row.push(entry.trim());
            entry = "";
          } else {
            entry += char;
          }
        }
        row.push(entry.trim());

        const obj: any = {};
        headers.forEach((header, index) => {
          let val = row[index] || "";
          val = val.replace(/^["']|["']$/g, "");
          obj[header] = val;
        });
        rawRows.push(obj);
      }

      setBulkProgress({ current: 0, total: rawRows.length });

      // Create a map for Category Name -> ID
      const catMap: Record<string, string> = {};
      categories?.forEach((c) => {
        catMap[c.name.toLowerCase()] = c.id;
        catMap[c.slug.toLowerCase()] = c.id;
      });

      let successCount = 0;
      let failCount = 0;

      for (let i = 0; i < rawRows.length; i++) {
        const item = rawRows[i];

        // Match category UUID
        const rawCat = (item.category || "").toLowerCase();
        let catId = catMap[rawCat] || null;

        // Fallback: If no category matches, default to Laptops or the first category
        if (!catId && categories && categories.length > 0) {
          catId = categories[0].id;
        }

        const price = parseFloat(item.price) || 0;
        const originalPrice = item.original_price ? parseFloat(item.original_price) : null;
        const discountPercent = item.discount_percent ? parseFloat(item.discount_percent) : 0;
        const stock = parseInt(item.stock) || 0;
        const rating = item.rating ? parseFloat(item.rating) : 0;
        const reviewsCount = item.reviews_count ? parseInt(item.reviews_count) : 0;

        try {
          const { error } = await supabase.rpc("upsert_product_by_desc", {
            p_name: item.name || "Unnamed Product",
            p_brand: item.brand || "Generic",
            p_model: item.model || null,
            p_ram: item.ram || null,
            p_rom: item.rom || null,
            p_category_id: catId,
            p_description: item.description || "",
            p_price: price,
            p_original_price: originalPrice,
            p_discount_percent: discountPercent,
            p_stock: stock,
            p_image_url: item.image_url || null,
            p_rating: rating,
            p_reviews_count: reviewsCount
          });

          if (error) throw error;
          successCount++;
        } catch (err) {
          console.error("Upsert failed for row:", item, err);
          failCount++;
        }

        setBulkProgress(prev => ({ ...prev, current: i + 1 }));
      }

      toast.success(`Bulk Upload Complete! Upserted: ${successCount}, Failed: ${failCount}`);
      queryClient.invalidateQueries({ queryKey: ["admin-products"] });
      setBulkDialogOpen(false);
      setBulkFile(null);
    } catch (err: any) {
      toast.error(err?.message || "Failed to process CSV file");
    } finally {
      setBulkUploading(false);
    }
  };

  const editProduct = (p: any) => {
    setEditingId(p.id);
    setForm({
      name: p.name, brand: p.brand, model: (p.specifications?.model as string) || "", ram: (p.specifications?.ram as string) || "", rom: (p.specifications?.rom as string) || "",
      category_id: p.category_id || "",
      description: p.description || "", price: String(p.price),
      original_price: p.original_price ? String(p.original_price) : "",
      discount_percent: p.discount_percent ? String(p.discount_percent) : "",
      stock: String(p.stock), image_url: p.image_url || "",
      rating: p.rating ? String(p.rating) : "", reviews_count: p.reviews_count ? String(p.reviews_count) : "",
    });
    setDialogOpen(true);
  };

  if (loading) return <Layout><div className="container mx-auto px-4 py-20 text-center">Loading...</div></Layout>;
  if (!user || !isAdminUser) return <Navigate to="/" replace />;

  const todayOrders = orders?.filter((o) => new Date(o.created_at).toDateString() === new Date().toDateString()) || [];
  const monthOrders = orders?.filter((o) => { const d = new Date(o.created_at); const n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear(); }) || [];

  let filteredProducts = products?.filter(p => categoryFilter === "all" || p.category_id === categoryFilter) || [];

  if (metricFilter === "added") {
    filteredProducts = filteredProducts.filter(p => new Date(p.created_at).toDateString() === today);
  } else if (metricFilter === "edited") {
    filteredProducts = filteredProducts.filter(p => {
      const inSession = sessionEditedIds.includes(p.id);
      if (inSession) return true;
      if (!p.updated_at) return false;
      const updateDate = new Date(p.updated_at);
      const createDate = new Date(p.created_at);
      return updateDate.toDateString() === today && Math.abs(updateDate.getTime() - createDate.getTime()) > 1000;
    });
  }

  const filteredOrders = (orders || []).filter((o) => {
    if (orderFilter === "all") return true;
    const d = new Date(o.created_at);
    const n = new Date();
    if (orderFilter === "today") return d.toDateString() === n.toDateString();
    if (orderFilter === "month") return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
    return true;
  });

  return (
    <Layout>
      <div className="container mx-auto px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-display font-bold text-foreground">Welcome, prashant singh sikarwar</h1>
              <p className="text-muted-foreground">Master Inventory & Analytics</p>
            </div>
            <div className="flex items-center gap-4">
              {metricFilter !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMetricFilter("all")}
                  className="text-accent hover:text-accent/80 font-medium"
                >
                  Clear Filter
                </Button>
              )}
              <Button onClick={fixCategories} variant="outline" size="sm" className="gap-2 border-accent text-accent hover:bg-accent/5">
                Sync Categories
              </Button>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Filter by Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories && categories.length > 0 ? (
                    categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="laptops">Laptops</SelectItem>
                      <SelectItem value="accessories">Accessories</SelectItem>
                      <SelectItem value="mobiles">Mobiles</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
              <Dialog open={dialogOpen} onOpenChange={(v) => { setDialogOpen(v); if (!v) { setForm(emptyForm); setEditingId(null); } }}>
                <DialogTrigger asChild>
                  <Button className="bg-secondary text-secondary-foreground hover:bg-secondary/90 gap-2 font-semibold">
                    <Plus className="h-4 w-4" /> Add Product
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
                  <DialogHeader><DialogTitle className="font-display">{editingId ? "Edit Product" : "Add Product"}</DialogTitle></DialogHeader>
                  <div className="space-y-4">
                    <div><Label>Name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" /></div>
                    <div>
                      <Label>Category *</Label>
                      <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                        <SelectTrigger className="mt-1">
                          <SelectValue placeholder={isCategoriesLoading ? "Loading categories..." : "Select category"} />
                        </SelectTrigger>
                        <SelectContent>
                          {categories?.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Brand *</Label>
                      <Select
                        value={customBrand ? "__other__" : form.brand}
                        onValueChange={(v) => {
                          if (v === "__other__") {
                            setCustomBrand(true);
                            setForm({ ...form, brand: "" });
                          } else {
                            setCustomBrand(false);
                            setForm({ ...form, brand: v });
                          }
                        }}
                      >
                        <SelectTrigger className="mt-1"><SelectValue placeholder="Select brand" /></SelectTrigger>
                        <SelectContent>
                          {BRANDS.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                          <SelectItem value="__other__">Other</SelectItem>
                        </SelectContent>
                      </Select>
                      {customBrand && (
                        <div className="mt-2">
                          <Input
                            value={form.brand}
                            onChange={(e) => setForm({ ...form, brand: e.target.value })}
                            placeholder="Type brand name"
                          />
                        </div>
                      )}
                    </div>
                    <div>
                      <Label>Description</Label>
                      <Textarea
                        value={form.description}
                        onChange={(e) => handleDescriptionChange(e.target.value)}
                        className="mt-1"
                        placeholder="Type a description — matching products will auto-fill the form"
                      />
                      {descMatchLoading && (
                        <p className="text-xs text-muted-foreground mt-1 animate-pulse">🔍 Searching for matching products...</p>
                      )}
                      {descMatch && !descMatchLoading && (
                        <div className="mt-2 p-3 bg-accent/10 border border-accent/30 rounded-lg flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-accent">Match found!</p>
                            <p className="text-sm font-semibold text-foreground truncate">{descMatch.name} — {descMatch.brand}</p>
                            <p className="text-xs text-muted-foreground">₹{Number(descMatch.price).toLocaleString()} · Stock: {descMatch.stock}</p>
                          </div>
                          <Button size="sm" onClick={() => applyDescMatch(descMatch)} className="bg-accent text-accent-foreground shrink-0 text-xs h-8">
                            Auto-fill
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Price (₹) *</Label><Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="mt-1" /></div>
                      <div><Label>Original Price</Label><Input type="number" value={form.original_price} onChange={(e) => setForm({ ...form, original_price: e.target.value })} className="mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Model</Label><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className="mt-1" /></div>
                      <div><Label>RAM</Label><Input value={form.ram} onChange={(e) => setForm({ ...form, ram: e.target.value })} className="mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>ROM</Label><Input value={form.rom} onChange={(e) => setForm({ ...form, rom: e.target.value })} className="mt-1" /></div>
                      <div><Label>Stock</Label><Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} className="mt-1" /></div>
                    </div>
                    <div><Label>Image URL</Label><Input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} placeholder="https://..." className="mt-1" /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Rating (0-5)</Label><Input type="number" step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className="mt-1" /></div>
                      <div><Label>Reviews Count</Label><Input type="number" value={form.reviews_count} onChange={(e) => setForm({ ...form, reviews_count: e.target.value })} className="mt-1" /></div>
                    </div>
                    <Button onClick={() => saveMutation.mutate()} disabled={!form.name || !form.brand || !form.price || saveMutation.isPending} className="w-full bg-accent text-accent-foreground font-semibold">
                      {saveMutation.isPending ? "Saving..." : editingId ? "Update Product" : "Add Product"}
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
              <Button
                variant="outline"
                className="border-accent text-accent hover:bg-accent/5 gap-2 font-semibold"
                onClick={() => setBulkWizardOpen(true)}
              >
                <Plus className="h-4 w-4" /> Bulk Upload
              </Button>
            </div>
          </div>

          {/* Enterprise Bulk Upload Wizard */}
          <BulkUploadWizard
            open={bulkWizardOpen}
            onClose={() => setBulkWizardOpen(false)}
            categories={categories}
          />


          <div className="grid md:grid-cols-4 gap-6 mb-10">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-all"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={handleShowTotalProducts}
              role="button"
              tabIndex={0}
            >
              <Package className="h-6 w-6 text-accent mb-3" />
              <p className="text-sm text-muted-foreground">Total Products</p>
              <p className="text-3xl font-display font-bold text-foreground">{products?.length || 0}</p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-all"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={handleShowOrdersAll}
              role="button"
              tabIndex={0}
            >
              <ShoppingBag className="h-6 w-6 text-accent mb-3" />
              <p className="text-sm text-muted-foreground">Total Orders</p>
              <p className="text-3xl font-display font-bold text-foreground">{orders?.length || 0}</p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-all"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={handleShowOrdersToday}
              role="button"
              tabIndex={0}
            >
              <BarChart3 className="h-6 w-6 text-accent mb-3" />
              <p className="text-sm text-muted-foreground">Today's Orders</p>
              <p className="text-3xl font-display font-bold text-foreground">{todayOrders.length}</p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-all"
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              onClick={handleShowOrdersMonth}
              role="button"
              tabIndex={0}
            >
              <BarChart3 className="h-6 w-6 text-accent mb-3" />
              <p className="text-sm text-muted-foreground">Monthly Orders</p>
              <p className="text-3xl font-display font-bold text-foreground">{monthOrders.length}</p>
            </motion.div>
          </div>

          {/* Today Activity */}
          <div className="grid md:grid-cols-3 gap-6 mb-10">
            <motion.div
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-shadow outline-none focus:ring-2 focus:ring-accent/50"
              role="button"
              tabIndex={0}
              onClick={handleShowAddedToday}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleShowAddedToday();
                }
              }}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              <p className="text-sm text-muted-foreground">Added Today</p>
              <p className="text-3xl font-display font-bold text-foreground">{addedTodayCount}</p>
            </motion.div>
            <motion.div
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-shadow outline-none focus:ring-2 focus:ring-accent/50"
              role="button"
              tabIndex={0}
              onClick={handleShowEditedToday}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleShowEditedToday();
                }
              }}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              <p className="text-sm text-muted-foreground">Edited Today</p>
              <p className="text-3xl font-display font-bold text-foreground">{editedTodayCount}</p>
            </motion.div>
            <motion.div
              className="bg-card border border-border rounded-xl p-6 card-shadow cursor-pointer hover:card-shadow-hover transition-shadow outline-none focus:ring-2 focus:ring-accent/50"
              role="button"
              tabIndex={0}
              onClick={handleShowDeletedToday}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleShowDeletedToday();
                }
              }}
              whileHover={{ y: -2, scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
            >
              <p className="text-sm text-muted-foreground">Deleted Today</p>
              <p className="text-3xl font-display font-bold text-foreground">{deletedTodayCount}</p>
            </motion.div>
          </div>

          {/* Products table / Deleted list */}
          <div id="inventory-section" className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-display font-bold text-foreground">
              {metricFilter === "deleted" ? "Recently Deleted Today" :
                metricFilter === "added" ? "Products Added Today" :
                  metricFilter === "edited" ? "Products Edited Today" :
                    "Master Inventory"}
            </h2>
            {metricFilter !== "all" && (
              <span className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded">
                Filtering by {metricFilter}
              </span>
            )}
          </div>

          <AnimatePresence mode="wait">
            {metricFilter === "deleted" ? (
              <div className="bg-card border border-border rounded-xl overflow-hidden card-shadow">
                {deletedItems.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/50 text-muted-foreground">
                          <th className="text-left p-4 font-semibold">Product Name</th>
                          <th className="text-left p-4 font-semibold">Brand</th>
                          <th className="text-right p-4 font-semibold">Last Known Price</th>
                          <th className="text-right p-4 font-semibold italic">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deletedItems.map((item, idx) => (
                          <tr key={idx} className="border-b border-border/50 opacity-70">
                            <td className="p-4 font-medium text-foreground">{item.name}</td>
                            <td className="p-4">{item.brand}</td>
                            <td className="p-4 text-right">₹{item.price.toLocaleString()}</td>
                            <td className="p-4 text-right text-destructive font-medium uppercase text-[10px]">Deleted</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <Trash2 className="h-12 w-12 mx-auto mb-3 text-muted-foreground/20" />
                    <p className="text-muted-foreground">No deletions recorded in this session yet.</p>
                  </div>
                )}
              </div>
            ) : metricFilter === "added" ? (
              <div className="space-y-6">
                <div className="bg-accent/5 border border-accent/20 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-accent/10 rounded-lg">
                      <Plus className="h-5 w-5 text-accent" />
                    </div>
                    <h3 className="text-lg font-display font-bold text-foreground">New Arrivals Today</h3>
                  </div>
                  <p className="text-sm text-muted-foreground">Showing only products added to the catalog today, {today}.</p>
                </div>
                {filteredProducts.length > 0 ? (
                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredProducts.map((p) => (
                      <motion.div
                        key={p.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="bg-card border border-border rounded-xl p-4 card-shadow flex gap-4 items-center"
                      >
                        <div className="w-16 h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
                          {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : <Package className="w-full h-full p-4 text-muted-foreground/20" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-bold text-accent uppercase tracking-wider">{p.brand}</p>
                          <h4 className="font-semibold text-foreground truncate">{p.name}</h4>
                          <p className="text-sm font-bold text-foreground">₹{Number(p.price).toLocaleString()}</p>
                        </div>
                        <button onClick={() => editProduct(p)} className="p-2 hover:bg-muted rounded-full text-muted-foreground transition-colors">
                          <Pencil className="h-4 w-4" />
                        </button>
                      </motion.div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12 bg-card border border-border rounded-xl">
                    <Package className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
                    <p className="text-muted-foreground">No new products added today yet.</p>
                  </div>
                )}
              </div>
            ) : metricFilter === "edited" ? (
              <div className="space-y-6">
                <div className="bg-secondary/5 border border-secondary/20 rounded-xl p-6">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-secondary/10 rounded-lg">
                      <Pencil className="h-5 w-5 text-secondary-foreground" />
                    </div>
                    <h3 className="text-lg font-display font-bold text-foreground">Recent Updates Today</h3>
                  </div>
                  <p className="text-sm text-muted-foreground">Reviewing products that received price or detail updates today.</p>
                </div>
                {filteredProducts.length > 0 ? (
                  <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border bg-muted/30">
                            <th className="text-left p-4 font-semibold">Modified Product</th>
                            <th className="text-left p-4 font-semibold">Brand</th>
                            <th className="text-right p-4 font-semibold">Current Price</th>
                            <th className="text-right p-4 font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((p) => (
                            <tr key={p.id} className="border-b border-border/50 hover:bg-muted/20">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 bg-muted rounded overflow-hidden">
                                    {p.image_url && <img src={p.image_url} alt="" className="w-full h-full object-cover" />}
                                  </div>
                                  <span className="font-medium truncate max-w-[200px]">{p.name}</span>
                                </div>
                              </td>
                              <td className="p-4 text-muted-foreground">{p.brand}</td>
                              <td className="p-4 text-right font-bold">₹{Number(p.price).toLocaleString()}</td>
                              <td className="p-4 text-right">
                                <Button variant="ghost" size="sm" onClick={() => editProduct(p)} className="h-8 w-8 p-0">
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 bg-card border border-border rounded-xl">
                    <Pencil className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
                    <p className="text-muted-foreground">No products edited today yet.</p>
                  </div>
                )}
              </div>
            ) : (
              <>
                {isLoading ? (
                  <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-16 bg-muted rounded-lg animate-pulse" />)}</div>
                ) : filteredProducts && filteredProducts.length > 0 ? (
                  <div className="bg-card border border-border rounded-xl overflow-hidden card-shadow">
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border bg-muted/50">
                            <th className="text-left p-4 font-display font-semibold text-foreground">Product</th>
                            <th className="text-left p-4 font-display font-semibold text-foreground">Brand</th>
                            <th className="text-left p-4 font-display font-semibold text-foreground">Category</th>
                            <th className="text-right p-4 font-display font-semibold text-foreground">Price</th>
                            <th className="text-right p-4 font-display font-semibold text-foreground">Stock</th>
                            <th className="text-right p-4 font-display font-semibold text-foreground">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((p) => (
                            <tr key={p.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                              <td className="p-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 bg-muted rounded overflow-hidden flex-shrink-0">
                                    {p.image_url ? <img src={p.image_url} alt="" className="w-full h-full object-cover" /> : null}
                                  </div>
                                  <span className="font-medium text-foreground truncate max-w-[200px]">{p.name}</span>
                                </div>
                              </td>
                              <td className="p-4 text-muted-foreground">{p.brand}</td>
                              <td className="p-4 text-muted-foreground">
                                {((p.categories as any)?.name === "Desktops" ? "Accessories" : (p.categories as any)?.name) || "—"}
                              </td>
                              <td className="p-4 text-right font-semibold text-foreground">
                                ₹{Number(p.price).toLocaleString()}
                                <button onClick={() => { setQuickEditId(p.id); setQuickPrice(String(p.price)); }} className="ml-2 p-1.5 hover:bg-accent/10 rounded text-accent"><Pencil className="h-4 w-4" /></button>
                              </td>
                              <td className="p-4 text-right text-muted-foreground">{p.stock}</td>
                              <td className="p-4 text-right">
                                <div className="flex justify-end gap-2">
                                  <button onClick={() => editProduct(p)} className="p-1.5 hover:bg-accent/10 rounded text-accent"><Pencil className="h-4 w-4" /></button>
                                  <button onClick={() => { if (confirm("Delete this product?")) deleteMutation.mutate(p.id); }} className="p-1.5 hover:bg-destructive/10 rounded text-destructive"><Trash2 className="h-4 w-4" /></button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 bg-card border border-border rounded-xl">
                    <Package className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
                    <p className="text-muted-foreground">No products found for this filter.</p>
                  </div>
                )}
              </>
            )}
          </AnimatePresence>

          {/* Quick Price Edit */}
          <Dialog open={!!quickEditId} onOpenChange={(v) => { if (!v) { setQuickEditId(null); setQuickPrice(""); } }}>
            <DialogContent className="max-w-sm">
              <DialogHeader><DialogTitle className="font-display">Quick Price Update</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <Label>New Price (₹)</Label>
                <Input type="number" value={quickPrice} onChange={(e) => setQuickPrice(e.target.value)} />
                <Button
                  onClick={async () => {
                    if (!quickEditId) return;
                    const val = parseFloat(quickPrice);
                    if (isNaN(val) || val < 0) { toast.error("Enter a valid price"); return; }
                    const { error } = await supabase.from("products").update({ price: val }).eq("id", quickEditId);
                    if (error) { toast.error(error.message || "Failed to update price"); return; }
                    toast.success("Price updated");
                    setSessionEdits(s => s + 1);
                    setSessionEditedIds(ids => quickEditId ? Array.from(new Set([...ids, quickEditId])) : ids);
                    setQuickEditId(null);
                    setQuickPrice("");
                    queryClient.invalidateQueries({ queryKey: ["admin-products"] });
                  }}
                  className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
                >
                  Save
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <div id="orders-section" className="mt-12 mb-4 flex items-center justify-between">
            <h2 className="text-xl font-display font-bold text-foreground">Orders</h2>
            {orderFilter !== "all" && (
              <span className="text-sm text-muted-foreground bg-muted px-2 py-1 rounded">
                Filtering orders by {orderFilter}
              </span>
            )}
          </div>
          <div className="mb-6 flex gap-2">
            <Button variant={orderFilter === "all" ? "default" : "outline"} size="sm" onClick={handleShowOrdersAll}>All</Button>
            <Button variant={orderFilter === "today" ? "default" : "outline"} size="sm" onClick={handleShowOrdersToday}>Today</Button>
            <Button variant={orderFilter === "month" ? "default" : "outline"} size="sm" onClick={handleShowOrdersMonth}>This Month</Button>
          </div>
          {filteredOrders.length > 0 ? (
            <div className="bg-card border border-border rounded-xl overflow-hidden card-shadow">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="text-left p-4 font-semibold">Order</th>
                      <th className="text-left p-4 font-semibold">Date</th>
                      <th className="text-right p-4 font-semibold">Status</th>
                      <th className="text-right p-4 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                        <td className="p-4 font-medium text-foreground">#{String(o.id).slice(0, 8)}</td>
                        <td className="p-4 text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</td>
                        <td className="p-4 text-right">
                          <span className="inline-block px-2 py-1 bg-accent/10 text-accent text-[10px] font-semibold rounded-full capitalize">{o.status}</span>
                        </td>
                        <td className="p-4 text-right font-bold">₹{Number(o.total_amount || 0).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 bg-card border border-border rounded-xl">
              <ShoppingBag className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-muted-foreground">No orders found for this filter.</p>
            </div>
          )}
        </motion.div>
      </div>
    </Layout>
  );
};

export default AdminDashboard;
