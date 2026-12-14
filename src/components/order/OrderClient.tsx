'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  ShoppingBag,
  Coffee,
  Utensils,
  MessageSquare,
  Plus,
  X,
  Trash2,
  CheckCircle2,
  Clock,
  ChefHat,
  Send,
  Wallet,
  QrCode,
  ArrowLeft,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { createClient } from '@/lib/supabase/client';
import {
  CafeTable,
  Category,
  MenuItem,
  Order,
  PaymentMethod,
  SelectedModifierSnapshot,
} from '@/types/database';
import {
  buildWhatsAppOrderUrl,
  CAFE_WA_DISPLAY,
  CAFE_WA_NUMBER,
  formatRupiah,
} from '@/utils/format';
import ModifierSheet from './ModifierSheet';

interface CartEntry {
  cartId: string;
  menuItem: MenuItem;
  quantity: number;
  selectedModifiers: SelectedModifierSnapshot[];
  notes: string;
  unitTotalPrice: number;
}

interface OrderClientProps {
  table: CafeTable;
  categories: Category[];
  initialMenuItems: MenuItem[];
}

const DEFAULT_RECOMMENDED_NAMES = [
  'Magelangan',
  'Mie Dok Dok',
  'Nutrisari All + Susu',
  'Jossu / Kuku Bima + Susu',
];

export default function OrderClient({
  table,
  categories,
  initialMenuItems,
}: OrderClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const storageKey = `queens_cafe_order_meja_${table.table_number}`;

  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [topMenuIds, setTopMenuIds] = useState<string[]>([]);

useEffect(() => {
  const fetchTopMenus = async () => {
    const { data, error } = await supabase.rpc('get_top_ordered_menus', {
      limit_count: 8,
    });
    if (!error && Array.isArray(data)) {
      setTopMenuIds(
        data.map((row: { menu_item_id: string }) => row.menu_item_id)
      );
    }
  };
  fetchTopMenus();
}, [supabase]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModifierItem, setActiveModifierItem] = useState<MenuItem | null>(null);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerWa, setCustomerWa] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASHIER');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [submittedItems, setSubmittedItems] = useState<CartEntry[]>([]);
  const [isStatusOpen, setIsStatusOpen] = useState(false);

  // Pulihkan pesanan terakhir dari localStorage jika pelanggan membuka ulang / klik Status
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          order: Order;
          items: CartEntry[];
        };
        if (parsed?.order?.id) {
          setActiveOrder(parsed.order);
          setSubmittedItems(parsed.items ?? []);
        }
      }
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, [storageKey]);

  // Sinkronisasi realtime ketersediaan stok & harga menu
  useEffect(() => {
    const channel = supabase
      .channel('public-menu-stock')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'menu_items' },
        (payload) => {
          const updated = payload.new as Partial<MenuItem> & { id: string };
          setMenuItems((prev) =>
            prev.map((item) =>
              item.id === updated.id
                ? {
                    ...item,
                    is_available:
                      typeof updated.is_available === 'boolean'
                        ? updated.is_available
                        : item.is_available,
                    price:
                      typeof updated.price === 'number'
                        ? updated.price
                        : item.price,
                  }
                : item
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  // Sinkronisasi realtime status pembayaran & dapur pesanan aktif
  useEffect(() => {
    if (!activeOrder?.id) return;

    const orderChannel = supabase
      .channel(`order-status-${activeOrder.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'orders',
          filter: `id=eq.${activeOrder.id}`,
        },
        (payload) => {
          setActiveOrder((prev) => {
            const nextOrder = prev
              ? { ...prev, ...(payload.new as Order) }
              : (payload.new as Order);
            try {
              localStorage.setItem(
                storageKey,
                JSON.stringify({ order: nextOrder, items: submittedItems })
              );
            } catch {
              // Abaikan
            }
            return nextOrder;
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(orderChannel);
    };
  }, [activeOrder?.id, storageKey, submittedItems, supabase]);

  // Item rekomendasi 2x2 pada bagian SERING DIPESAN
  const recommendedItems = useMemo(() => {
  const picked: MenuItem[] = [];

  // 1. Prioritaskan menu terlaris dari riwayat penjualan lunas
  for (const topId of topMenuIds) {
    const found = menuItems.find((m) => m.id === topId && m.is_available);
    if (found && !picked.some((p) => p.id === found.id)) {
      picked.push(found);
    }
    if (picked.length === 4) return picked;
  }

  // 2. Lengkapi dari daftar rekomendasi bawaan jika transaksi belum 4 menu
  for (const targetName of DEFAULT_RECOMMENDED_NAMES) {
    const found = menuItems.find(
      (m) =>
        m.is_available &&
        m.name.toLowerCase() === targetName.toLowerCase()
    );
    if (found && !picked.some((p) => p.id === found.id)) {
      picked.push(found);
    }
    if (picked.length === 4) return picked;
  }

  // 3. Cadangan terakhir dari katalog yang tersedia
  for (const item of menuItems) {
    if (item.is_available && !picked.some((p) => p.id === item.id)) {
      picked.push(item);
    }
    if (picked.length === 4) break;
  }

  return picked.slice(0, 4);
}, [menuItems, topMenuIds]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchCat =
        selectedCategory === 'ALL' || item.category_id === selectedCategory;
      const matchSearch = item.name
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      return matchCat && matchSearch;
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const visibleCategories = useMemo(() => {
    if (selectedCategory === 'ALL') return categories;
    return categories.filter((c) => c.id === selectedCategory);
  }, [categories, selectedCategory]);

  const totalCartItems = cart.reduce((sum, entry) => sum + entry.quantity, 0);
  const totalCartAmount = cart.reduce(
    (sum, entry) => sum + entry.unitTotalPrice * entry.quantity,
    0
  );

  const handleAddToCart = (payload: {
    menuItem: MenuItem;
    quantity: number;
    selectedModifiers: SelectedModifierSnapshot[];
    notes: string;
    unitTotalPrice: number;
  }) => {
    const signature = `${payload.menuItem.id}|${payload.selectedModifiers
      .map((m) => m.option_name)
      .sort()
      .join(',')}|${payload.notes}`;

    setCart((prev) => {
      const existingIdx = prev.findIndex((c) => c.cartId === signature);
      if (existingIdx > -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + payload.quantity,
        };
        return updated;
      }
      return [
        ...prev,
        {
          cartId: signature,
          ...payload,
        },
      ];
    });
    setActiveModifierItem(null);
  };

  const removeCartItem = (cartId: string) => {
    setCart((prev) => prev.filter((item) => item.cartId !== cartId));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      setSubmitError('Nama pemesan wajib diisi agar pesanan mudah diantar.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const { data: createdOrder, error: orderError } = await supabase
        .from('orders')
        .insert({
          table_number: table.table_number,
          customer_name: customerName.trim(),
          customer_wa: customerWa.trim() || null,
          total_amount: totalCartAmount,
          payment_method: paymentMethod,
          payment_status: 'UNPAID',
          order_status: 'PENDING',
        })
        .select('*')
        .single();

      if (orderError || !createdOrder) {
        throw new Error(orderError?.message || 'Gagal membuat pesanan.');
      }

      const orderItemsPayload = cart.map((entry) => ({
        order_id: createdOrder.id,
        menu_item_id: entry.menuItem.id,
        menu_name_snapshot: entry.menuItem.name,
        quantity: entry.quantity,
        unit_price: entry.unitTotalPrice,
        selected_modifiers: entry.selectedModifiers,
        item_notes: entry.notes || null,
        subtotal: entry.unitTotalPrice * entry.quantity,
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsPayload);

      if (itemsError) {
        throw new Error(itemsError.message);
      }

      const savedItems = [...cart];
      const typedOrder = createdOrder as Order;

      setSubmittedItems(savedItems);
      setActiveOrder(typedOrder);
      setCart([]);
      setIsCheckoutOpen(false);
      setIsStatusOpen(true);

      try {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ order: typedOrder, items: savedItems })
        );
      } catch {
        // Abaikan
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Terjadi gangguan koneksi. Silakan coba lagi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const showRecommended =
    selectedCategory === 'ALL' && searchQuery.trim() === '';

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#1C1917] pb-28">
      {/* Container Utama Mobile-First */}
      <div className="max-w-md mx-auto min-h-screen bg-[#F7F5F0] border-x border-[#EAE6DF]/70">
        {/* Sticky Top Header */}
        <header className="bg-white border-b border-[#EAE6DF] sticky top-0 z-30">
          <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-2">
            {/* Brand & Nomor Meja */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#9A3412] text-white flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm font-extrabold uppercase tracking-tight text-[#1C1917] leading-tight truncate">
                  QUEEN&apos;S CAFE
                </h1>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[#FDF4EE] text-[#9A3412] border border-[#F5D6C3]">
                    MEJA{String(table.table_number).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] font-medium text-[#78716C]">
                    Dine-In
                  </span>
                </div>
              </div>
            </div>

            {/* Tombol Status & WA */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsStatusOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FEF9EC] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[#B45309] text-xs font-bold transition-colors"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    activeOrder
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-[#D97706]'
                  }`}
                />
                <span>Status</span>
              </button>

              <a
                href={`https://wa.me/${CAFE_WA_NUMBER}`}
                target="_blank"
                rel="noopener noreferrer"
                title={`Chat WhatsApp Queen's Cafe (${CAFE_WA_DISPLAY})`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F5F3EF] hover:bg-[#EAE6DF] border border-[#E7E5E4] text-[#15803D] text-xs font-bold transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>WA</span>
              </a>
            </div>
          </div>

          {/* Search Bar & Category Pills */}
          <div className="px-4 pb-3 space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu makanan atau minuman..."
                className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-[#E7E5E4] bg-[#F5F3EF] focus:bg-white focus:outline-none focus:border-[#9A3412] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78716C]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-[#F3F0EA] text-[#44403C] hover:bg-[#E7E5E4]'
                }`}
              >
                Semua{' '}
                <span
                  className={`ml-0.5 font-mono text-[11px] ${
                    selectedCategory === 'ALL'
                      ? 'text-[#D6D3D1]'
                      : 'text-[#78716C]'
                  }`}
                >
                  {menuItems.length}
                </span>
              </button>

              {categories.map((cat) => {
                const count = menuItems.filter(
                  (m) => m.category_id === cat.id
                ).length;
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                      isActive
                        ? 'bg-[#1C1917] text-white'
                        : 'bg-[#F3F0EA] text-[#44403C] hover:bg-[#E7E5E4]'
                    }`}
                  >
                    {cat.name}{' '}
                    <span
                      className={`ml-0.5 font-mono text-[11px] ${
                        isActive ? 'text-[#D6D3D1]' : 'text-[#78716C]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Konten Utama */}
        <main className="px-4 pt-4 space-y-6">
          {/* Bagian SERING DIPESAN (Grid 2x2) */}
          {showRecommended && recommendedItems.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#44403C]">
                  SERING DIPESAN
                </h2>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
                  REKOMENDASI
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {recommendedItems.map((item) => (
                  <button
                    key={`rec-${item.id}`}
                    type="button"
                    disabled={!item.is_available}
                    onClick={() => setActiveModifierItem(item)}
                    className={`text-left bg-white border border-[#EAE6DF] rounded-2xl p-3 flex flex-col justify-between transition-colors ${
                      item.is_available
                        ? 'hover:border-[#9A3412]'
                        : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div>
                      <span className="inline-block text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#F5F3EF] text-[#78716C]">
                        {item.categories?.name ?? 'MENU'}
                      </span>
                      <p className="text-xs font-bold text-[#1C1917] mt-2 line-clamp-1">
                        {item.name}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#F3F0EA] flex items-center justify-between gap-1">
                      <span className="font-mono text-xs font-extrabold text-[#9A3412]">
                        {formatRupiah(item.price)}
                      </span>
                      <span className="w-6 h-6 rounded-lg bg-[#FDF8F4] border border-[#F5D6C3] text-[#9A3412] flex items-center justify-center shrink-0">
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Daftar Menu Dikelompokkan per Kategori */}
          {filteredMenu.length === 0 ? (
            <div className="bg-white border border-[#EAE6DF] rounded-2xl p-8 text-center space-y-1">
              <p className="text-sm font-bold text-[#1C1917]">
                Menu tidak ditemukan
              </p>
              <p className="text-xs text-[#78716C]">
                Coba kata kunci lain atau pilih kategori Semua.
              </p>
            </div>
          ) : (
            visibleCategories.map((cat) => {
              const catItems = filteredMenu.filter(
                (m) => m.category_id === cat.id
              );
              if (catItems.length === 0) return null;

              const isFood = cat.name.toLowerCase().includes('makanan');

              return (
                <section key={cat.id} className="space-y-3">
                  {/* Header Kategori */}
                  <div className="flex items-baseline justify-between pb-2 border-b border-[#E7E5E4]">
                    <h2 className="text-base font-extrabold text-[#1C1917]">
                      {cat.name}
                    </h2>
                    <span className="font-mono text-xs text-[#78716C]">
                      {catItems.length} item
                    </span>
                  </div>

                  {/* Kartu Menu Vertikal */}
                  <div className="space-y-2.5">
                    {catItems.map((item) => {
                      const links = item.menu_modifier_links ?? [];
                      const hasVariant = links.some(
                        (l) => l.modifier_groups && l.modifier_groups.is_required
                      );
                      const hasTopping = links.some(
                        (l) =>
                          l.modifier_groups &&
                          (!l.modifier_groups.is_required ||
                            l.modifier_groups.name
                              .toLowerCase()
                              .includes('toping'))
                      );

                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={!item.is_available}
                          onClick={() => setActiveModifierItem(item)}
                          className={`w-full text-left bg-white border rounded-2xl p-3.5 flex items-start gap-3 transition-colors ${
                            item.is_available
                              ? 'border-[#EAE6DF] hover:border-[#9A3412]'
                              : 'border-[#EAE6DF] opacity-60 cursor-not-allowed bg-[#F5F5F4]/70'
                          }`}
                        >
                          {/* Kotak Ikon Kategori di Kiri */}
                          <div className="w-11 h-11 rounded-xl bg-[#F5F3EF] border border-[#EAE6DF] text-[#9A3412] flex items-center justify-center shrink-0 mt-0.5">
                            {isFood ? (
                              <Utensils className="w-5 h-5" />
                            ) : (
                              <Coffee className="w-5 h-5" />
                            )}
                          </div>

                          {/* Detail Menu & Harga */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-bold text-[#1C1917] leading-snug">
                                {item.name}
                              </h3>
                              <span className="font-mono text-xs sm:text-sm font-extrabold text-[#1C1917] shrink-0">
                                {formatRupiah(item.price)}
                              </span>
                            </div>

                            {item.description && (
                              <p className="text-xs text-[#78716C] line-clamp-2 leading-relaxed mt-1">
                                {item.description}
                              </p>
                            )}

                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {!item.is_available ? (
                                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                                    HABIS
                                  </span>
                                ) : (
                                  <>
                                    {hasVariant && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#FDF4EE] text-[#9A3412] border border-[#F5D6C3]">
                                        PILIH VARIAN
                                      </span>
                                    )}
                                    {hasTopping && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#F5F3EF] text-[#57534E] border border-[#E7E5E4]">
                                        + TOPING
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>

                              {item.is_available && (
                                <span className="w-7 h-7 rounded-lg bg-[#FDF8F4] border border-[#F5D6C3] text-[#9A3412] flex items-center justify-center shrink-0">
                                  <Plus className="w-4 h-4 stroke-[2.5]" />
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </main>
      </div>

      {/* Floating Cart Bar */}
      {totalCartItems > 0 && !isCheckoutOpen && !isStatusOpen && (
        <div className="fixed bottom-4 inset-x-0 z-30 px-4">
          <div className="max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full bg-[#1C1917] hover:bg-[#292524] text-white rounded-2xl px-4 py-3.5 shadow-lg flex items-center justify-between transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#9A3412] flex items-center justify-center font-mono text-xs font-bold">
                  {totalCartItems}
                </div>
                <div className="text-left">
                  <p className="text-[11px] text-[#D6D3D1]">
                    Lihat Keranjang &amp; Checkout
                  </p>
                  <p className="text-sm font-bold">MEJA{table.table_number}</p>
                </div>
              </div>
              <span className="font-mono text-base font-extrabold">
                {formatRupiah(totalCartAmount)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Sheet Pilihan Varian & Toping */}
      {activeModifierItem && (
        <ModifierSheet
          item={activeModifierItem}
          onClose={() => setActiveModifierItem(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {/* Modal Checkout */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-[#F7F5F0] overflow-y-auto">
          <div className="max-w-md mx-auto min-h-screen bg-[#F7F5F0] border-x border-[#EAE6DF] flex flex-col">
            <div className="bg-white border-b border-[#EAE6DF] px-4 h-14 flex items-center justify-between sticky top-0 z-10">
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#44403C]"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Menu
              </button>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#FDF4EE] text-[#9A3412] border border-[#F5D6C3]">
                Meja{String(table.table_number).padStart(2, '0')}
              </span>
            </div>

            <form onSubmit={handlePlaceOrder} className="p-4 space-y-4 flex-1">
              <div className="bg-white border border-[#EAE6DF] rounded-2xl p-4 space-y-3">
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#9A3412]" />
                  Pesanan Anda ({totalCartItems} item)
                </h2>

                {cart.length === 0 ? (
                  <p className="text-xs text-[#78716C] py-4 text-center">
                    Keranjang kosong.
                  </p>
                ) : (
                  <div className="divide-y divide-[#EAE6DF]">
                    {cart.map((entry) => (
                      <div
                        key={entry.cartId}
                        className="py-3 flex justify-between gap-3"
                      >
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold">
                            {entry.menuItem.name}{' '}
                            <span className="font-mono text-xs text-[#9A3412]">
                              x{entry.quantity}
                            </span>
                          </p>
                          {entry.selectedModifiers.length > 0 && (
                            <p className="text-xs text-[#57534E]">
                              {entry.selectedModifiers
                                .map((m) =>
                                  m.extra_price > 0
                                    ? `${m.option_name} (+${formatRupiah(m.extra_price)})`
                                    : m.option_name
                                )
                                .join(', ')}
                            </p>
                          )}
                          {entry.notes && (
                            <p className="text-[11px] italic text-[#78716C]">
                              Catatan: {entry.notes}
                            </p>
                          )}
                          <p className="font-mono text-xs font-semibold text-[#1C1917] pt-1">
                            {formatRupiah(entry.unitTotalPrice * entry.quantity)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(entry.cartId)}
                          className="p-2 text-[#A8A29E] hover:text-[#B91C1C] self-start"
                          aria-label="Hapus item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#EAE6DF] rounded-2xl p-4 space-y-3.5">
                <h2 className="text-sm font-bold">Identitas Pemesan</h2>
                <div>
                  <label className="block text-xs font-semibold text-[#44403C] mb-1">
                    Nama Pemesan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Masukkan nama Anda..."
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#D6D3D1] bg-[#F7F5F0] focus:bg-white focus:outline-none focus:border-[#9A3412]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44403C] mb-1">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    type="tel"
                    value={customerWa}
                    onChange={(e) => setCustomerWa(e.target.value)}
                    placeholder="Contoh: 083879078302"
                    className="w-full px-3 py-2.5 text-sm rounded-xl border border-[#D6D3D1] bg-[#F7F5F0] focus:bg-white focus:outline-none focus:border-[#9A3412]"
                  />
                </div>
              </div>

              <div className="bg-white border border-[#EAE6DF] rounded-2xl p-4 space-y-3">
                <h2 className="text-sm font-bold">Metode Pembayaran</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASHIER')}
                    className={`p-3 rounded-xl border text-left space-y-1 transition-colors ${
                      paymentMethod === 'CASHIER'
                        ? 'border-[#9A3412] bg-[#9A3412]/5'
                        : 'border-[#EAE6DF] bg-white'
                    }`}
                  >
                    <Wallet className="w-4 h-4 text-[#9A3412]" />
                    <p className="text-xs font-bold">Bayar di Kasir</p>
                    <p className="text-[11px] text-[#78716C]">
                      Tunai / QRIS meja kasir
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('QRIS')}
                    className={`p-3 rounded-xl border text-left space-y-1 transition-colors ${
                      paymentMethod === 'QRIS'
                        ? 'border-[#9A3412] bg-[#9A3412]/5'
                        : 'border-[#EAE6DF] bg-white'
                    }`}
                  >
                    <QrCode className="w-4 h-4 text-[#9A3412]" />
                    <p className="text-xs font-bold">QRIS</p>
                    <p className="text-[11px] text-[#78716C]">
                      Tampilkan kode QRIS
                    </p>
                  </button>
                </div>
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || cart.length === 0}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#9A3412] hover:bg-[#7C2D12] disabled:bg-[#D6D3D1] text-white font-bold text-sm flex items-center justify-between transition-colors"
              >
                <span>
                  {isSubmitting
                    ? 'Memproses Pesanan...'
                    : 'Kirim Pesanan Sekarang'}
                </span>
                <span className="font-mono">
                  {formatRupiah(totalCartAmount)}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Layar Tracking Status Pesanan (Dibuka otomatis setelah order atau lewat tombol Status) */}
      {isStatusOpen && (
        <div className="fixed inset-0 z-50 bg-[#F7F5F0] overflow-y-auto">
          <div className="max-w-md mx-auto min-h-screen bg-[#F7F5F0] border-x border-[#EAE6DF] pb-12">
            <header className="bg-white border-b border-[#EAE6DF] sticky top-0 z-20 px-4 h-14 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsStatusOpen(false)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#44403C]"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Menu
              </button>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#1C1917] text-white">
                Meja{String(table.table_number).padStart(2, '0')}
              </span>
            </header>

            {!activeOrder ? (
              <div className="p-4 pt-12">
                <div className="bg-white border border-[#EAE6DF] rounded-2xl p-6 text-center space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FEF9EC] border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
                    <Clock className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-[#1C1917]">
                    Belum Ada Pesanan Aktif
                  </h2>
                  <p className="text-xs text-[#78716C] leading-relaxed">
                    Silakan pilih menu makanan atau minuman terlebih dahulu untuk
                    membuat pesanan dari Meja{table.table_number}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setIsStatusOpen(false)}
                    className="w-full py-3 px-4 rounded-xl bg-[#9A3412] text-white text-xs font-bold"
                  >
                    Lihat Daftar Menu
                  </button>
                </div>
              </div>
            ) : (
              <main className="px-4 pt-5 space-y-4">
                {(() => {
                  const isPaid = activeOrder.payment_status === 'PAID';
                  const isCooking = activeOrder.order_status === 'COOKING';
                  const isCompleted = activeOrder.order_status === 'COMPLETED';

                  const waReceiptUrl = buildWhatsAppOrderUrl(
                    activeOrder,
                    submittedItems.map((i) => ({
                      name: i.menuItem.name,
                      quantity: i.quantity,
                      subtotal: i.unitTotalPrice * i.quantity,
                      modifiers: i.selectedModifiers,
                      notes: i.notes,
                    }))
                  );

                  return (
                    <>
                      <div className="bg-white border border-[#EAE6DF] rounded-2xl p-5 text-center space-y-2">
                        <p className="text-xs uppercase tracking-wider font-semibold text-[#78716C]">
                          Kode Pesanan Anda
                        </p>
                        <p className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-[#9A3412]">
                          {activeOrder.order_code}
                        </p>
                        <p className="text-xs text-[#57534E]">
                          Atas nama{' '}
                          <span className="font-semibold text-[#1C1917]">
                            {activeOrder.customer_name}
                          </span>
                        </p>

                        {!isPaid && activeOrder.payment_method === 'CASHIER' && (
                          <div className="mt-3 p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] text-left">
                            <strong>Bayar di Kasir:</strong> Tunjukkan kode
                            pesanan{' '}
                            <span className="font-mono font-bold">
                              {activeOrder.order_code}
                            </span>{' '}
                            ke kasir untuk pembayaran tunai atau QRIS warung.
                          </div>
                        )}

                        {!isPaid && activeOrder.payment_method === 'QRIS' && (
                          <div className="mt-3 p-4 rounded-xl bg-[#F7F5F0] border border-[#EAE6DF] flex flex-col items-center gap-2">
                            <p className="text-xs font-semibold text-[#1C1917]">
                              Scan QRIS Queen&apos;s Cafe (
                              {formatRupiah(activeOrder.total_amount)})
                            </p>
                            <div className="p-2.5 bg-white border border-[#EAE6DF] rounded-xl">
                              <QRCodeSVG
                                value={`QUEENSCAFE|${activeOrder.order_code}|${activeOrder.total_amount}`}
                                size={156}
                              />
                            </div>
                            <p className="text-[11px] text-[#78716C]">
                              Status otomatis berubah setelah pembayaran
                              terverifikasi kasir atau sistem.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="bg-white border border-[#EAE6DF] rounded-2xl p-5 space-y-4">
                        <div className="flex items-center justify-between">
                          <h2 className="text-sm font-bold">
                            Status Pesanan Live
                          </h2>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            Live Sync
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                isPaid
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-100 text-amber-800 border border-amber-300'
                              }`}
                            >
                              {isPaid ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Clock className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold">
                                {isPaid
                                  ? 'Pembayaran Lunas'
                                  : 'Menunggu Pembayaran'}
                              </p>
                              <p className="text-xs text-[#78716C]">
                                {isPaid
                                  ? 'Pesanan telah diteruskan ke dapur'
                                  : 'Selesaikan pembayaran di kasir atau QRIS'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                isCooking || isCompleted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#F5F5F4] text-[#A8A29E]'
                              }`}
                            >
                              <ChefHat className="w-4 h-4" />
                            </div>
                            <div>
                              <p
                                className={`text-sm font-semibold ${
                                  isCooking || isCompleted
                                    ? 'text-[#1C1917]'
                                    : 'text-[#A8A29E]'
                                }`}
                              >
                                Sedang Dimasak
                              </p>
                              <p className="text-xs text-[#78716C]">
                                Tim dapur Queen&apos;s Cafe menyiapkan hidangan
                                Anda
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                isCompleted
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#F5F5F4] text-[#A8A29E]'
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </div>
                            <div>
                              <p
                                className={`text-sm font-semibold ${
                                  isCompleted
                                    ? 'text-[#1C1917]'
                                    : 'text-[#A8A29E]'
                                }`}
                              >
                                Siap Diantar ke Meja{table.table_number}
                              </p>
                              <p className="text-xs text-[#78716C]">
                                Selamat menikmati hidangan Anda
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {submittedItems.length > 0 && (
                        <div className="bg-white border border-[#EAE6DF] rounded-2xl p-5 space-y-3">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-[#78716C]">
                            Rincian Pesanan
                          </h3>
                          <div className="divide-y divide-[#EAE6DF]">
                            {submittedItems.map((entry) => (
                              <div
                                key={entry.cartId}
                                className="py-2.5 flex justify-between gap-3"
                              >
                                <div>
                                  <p className="text-sm font-semibold">
                                    {entry.menuItem.name}{' '}
                                    <span className="font-mono text-xs text-[#78716C]">
                                      x{entry.quantity}
                                    </span>
                                  </p>
                                  {entry.selectedModifiers.length > 0 && (
                                    <p className="text-xs text-[#57534E] mt-0.5">
                                      {entry.selectedModifiers
                                        .map((m) => m.option_name)
                                        .join(', ')}
                                    </p>
                                  )}
                                  {entry.notes && (
                                    <p className="text-[11px] italic text-[#78716C] mt-0.5">
                                      Catatan: {entry.notes}
                                    </p>
                                  )}
                                </div>
                                <p className="font-mono text-sm font-semibold shrink-0">
                                  {formatRupiah(
                                    entry.unitTotalPrice * entry.quantity
                                  )}
                                </p>
                              </div>
                            ))}
                          </div>
                          <div className="pt-3 border-t border-[#EAE6DF] flex items-center justify-between">
                            <span className="text-sm font-bold">
                              Total Pembayaran
                            </span>
                            <span className="font-mono text-base font-extrabold text-[#9A3412]">
                              {formatRupiah(activeOrder.total_amount)}
                            </span>
                          </div>
                        </div>
                      )}

                      <div className="space-y-2.5 pt-1">
                        {submittedItems.length > 0 && (
                          <a
                            href={waReceiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-3.5 px-4 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                          >
                            <Send className="w-4 h-4" />
                            Kirim Rincian ke WA Queen&apos;s Cafe
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => setIsStatusOpen(false)}
                          className="w-full py-3 px-4 rounded-2xl border border-[#D6D3D1] bg-white hover:bg-[#F5F5F4] text-[#1C1917] font-semibold text-sm transition-colors"
                        >
                          + Tambah Pesanan Baru
                        </button>
                      </div>
                    </>
                  );
                })()}
              </main>
            )}
          </div>
        </div>
      )}
    </div>
  );
}