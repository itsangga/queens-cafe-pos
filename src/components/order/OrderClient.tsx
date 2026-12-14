'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  ShoppingBag,
  PhoneCall,
  UtensilsCrossed,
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

export default function OrderClient({
  table,
  categories,
  initialMenuItems,
}: OrderClientProps) {
  const supabase = useMemo(() => createClient(), []);

  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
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
          setActiveOrder((prev) =>
            prev ? { ...prev, ...(payload.new as Order) } : (payload.new as Order)
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(orderChannel);
    };
  }, [activeOrder?.id, supabase]);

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

      setSubmittedItems([...cart]);
      setActiveOrder(createdOrder as Order);
      setCart([]);
      setIsCheckoutOpen(false);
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

  if (activeOrder) {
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
      <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] pb-12">
        <header className="bg-white border-b border-[#E7E5E4] sticky top-0 z-20">
          <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-[#9A3412]" />
              <span className="font-bold text-sm">Queen&apos;s Cafe</span>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#1C1917] text-white">
              Meja #{String(table.table_number).padStart(2, '0')}
            </span>
          </div>
        </header>

        <main className="max-w-lg mx-auto px-4 pt-5 space-y-4">
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 text-center space-y-2">
            <p className="text-xs uppercase tracking-wider font-semibold text-[#78716C]">
              Kode Pesanan Anda
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-extrabold tracking-tight text-[#9A3412]">
              {activeOrder.order_code}
            </p>
            <p className="text-xs text-[#57534E]">
              Atas nama <span className="font-semibold text-[#1C1917]">{activeOrder.customer_name}</span>
            </p>

            {!isPaid && activeOrder.payment_method === 'CASHIER' && (
              <div className="mt-3 p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] text-left">
                <strong>Bayar di Kasir:</strong> Tunjukkan kode pesanan{' '}
                <span className="font-mono font-bold">{activeOrder.order_code}</span>{' '}
                di atas ke kasir untuk pembayaran tunai atau QRIS warung.
              </div>
            )}

            {!isPaid && activeOrder.payment_method === 'QRIS' && (
              <div className="mt-3 p-4 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] flex flex-col items-center gap-2">
                <p className="text-xs font-semibold text-[#1C1917]">
                  Scan QRIS Queen&apos;s Cafe ({formatRupiah(activeOrder.total_amount)})
                </p>
                <div className="p-2.5 bg-white border border-[#E7E5E4] rounded-lg">
                  <QRCodeSVG
                    value={`QUEENSCAFE|${activeOrder.order_code}|${activeOrder.total_amount}`}
                    size={156}
                  />
                </div>
                <p className="text-[11px] text-[#78716C]">
                  Status otomatis berubah setelah pembayaran terverifikasi kasir atau sistem.
                </p>
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Status Pesanan Live</h2>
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
                  {isPaid ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    {isPaid ? 'Pembayaran Lunas' : 'Menunggu Pembayaran'}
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
                      isCooking || isCompleted ? 'text-[#1C1917]' : 'text-[#A8A29E]'
                    }`}
                  >
                    Sedang Dimasak
                  </p>
                  <p className="text-xs text-[#78716C]">
                    Tim dapur Queen&apos;s Cafe menyiapkan hidangan Anda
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
                      isCompleted ? 'text-[#1C1917]' : 'text-[#A8A29E]'
                    }`}
                  >
                    Siap Diantar ke Meja #{table.table_number}
                  </p>
                  <p className="text-xs text-[#78716C]">
                    Selamat menikmati hidangan Anda
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#78716C]">
              Rincian Pesanan
            </h3>
            <div className="divide-y divide-[#E7E5E4]">
              {submittedItems.map((entry) => (
                <div key={entry.cartId} className="py-2.5 flex justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {entry.menuItem.name}{' '}
                      <span className="font-mono text-xs text-[#78716C]">
                        x{entry.quantity}
                      </span>
                    </p>
                    {entry.selectedModifiers.length > 0 && (
                      <p className="text-xs text-[#57534E] mt-0.5">
                        {entry.selectedModifiers.map((m) => m.option_name).join(', ')}
                      </p>
                    )}
                    {entry.notes && (
                      <p className="text-[11px] italic text-[#78716C] mt-0.5">
                        Catatan: {entry.notes}
                      </p>
                    )}
                  </div>
                  <p className="font-mono text-sm font-semibold shrink-0">
                    {formatRupiah(entry.unitTotalPrice * entry.quantity)}
                  </p>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-[#E7E5E4] flex items-center justify-between">
              <span className="text-sm font-bold">Total Pembayaran</span>
              <span className="font-mono text-base font-extrabold text-[#9A3412]">
                {formatRupiah(activeOrder.total_amount)}
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <a
              href={waReceiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              Kirim Rincian ke WA Queen&apos;s Cafe
            </a>

            <button
              type="button"
              onClick={() => {
                setActiveOrder(null);
                setSubmittedItems([]);
              }}
              className="w-full py-3 px-4 rounded-xl border border-[#D6D3D1] bg-white hover:bg-[#F5F5F4] text-[#1C1917] font-semibold text-sm transition-colors"
            >
              + Tambah Pesanan Baru
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] pb-28">
      <header className="bg-white border-b border-[#E7E5E4] sticky top-0 z-30">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#9A3412] text-white flex items-center justify-center shrink-0">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight leading-none">
                Queen&apos;s Cafe
              </h1>
              <p className="text-[11px] text-[#78716C] mt-1">
                Scan, Pilih &amp; Pesan dari Meja
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold px-2.5 py-1.5 rounded-lg bg-[#1C1917] text-white">
              Meja #{String(table.table_number).padStart(2, '0')}
            </span>
            <a
              href={`https://wa.me/${CAFE_WA_NUMBER}`}
              target="_blank"
              rel="noopener noreferrer"
              title={`Bantuan WhatsApp ${CAFE_WA_DISPLAY}`}
              className="p-2 rounded-lg border border-[#E7E5E4] text-[#44403C] hover:bg-[#F5F5F4]"
            >
              <PhoneCall className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="max-w-2xl mx-auto px-4 pb-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nasi goreng, mie tek tek, kopi, nutrisari..."
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9A3412]"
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
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                selectedCategory === 'ALL'
                  ? 'bg-[#9A3412] text-white'
                  : 'bg-[#F5F5F4] text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Semua ({menuItems.length})
            </button>
            {categories.map((cat) => {
              const count = menuItems.filter((m) => m.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-[#9A3412] text-white'
                      : 'bg-[#F5F5F4] text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {cat.name} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4">
        {filteredMenu.length === 0 ? (
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-8 text-center space-y-1">
            <p className="text-sm font-semibold text-[#1C1917]">
              Menu tidak ditemukan
            </p>
            <p className="text-xs text-[#78716C]">
              Coba kata kunci lain atau pilih kategori Semua.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredMenu.map((item) => {
              const hasModifiers = (item.menu_modifier_links?.length ?? 0) > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!item.is_available}
                  onClick={() => setActiveModifierItem(item)}
                  className={`text-left bg-white border rounded-xl p-3.5 flex items-center justify-between gap-3 transition-colors ${
                    item.is_available
                      ? 'border-[#E7E5E4] hover:border-[#9A3412]'
                      : 'border-[#E7E5E4] opacity-60 cursor-not-allowed bg-[#F5F5F4]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C]">
                        {item.categories?.name}
                      </span>
                      {!item.is_available && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                          Habis
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm font-bold text-[#1C1917] truncate">
                      {item.name}
                    </h2>
                    {item.description && (
                      <p className="text-xs text-[#78716C] line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                    <div className="pt-1 flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-[#9A3412]">
                        {formatRupiah(item.price)}
                      </span>
                      {item.is_available && (
                        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-[#FAF8F5] border border-[#D6D3D1] text-[#1C1917]">
                          {hasModifiers ? '+ Pilih Varian' : '+ Tambah'}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {totalCartItems > 0 && !isCheckoutOpen && (
        <div className="fixed bottom-4 inset-x-0 z-30 px-4">
          <div className="max-w-2xl mx-auto">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full bg-[#1C1917] hover:bg-[#292524] text-white rounded-xl px-4 py-3.5 shadow-lg flex items-center justify-between transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#9A3412] flex items-center justify-center font-mono text-xs font-bold">
                  {totalCartItems}
                </div>
                <div className="text-left">
                  <p className="text-xs text-[#D6D3D1]">Lihat Keranjang &amp; Checkout</p>
                  <p className="text-sm font-bold">Meja #{table.table_number}</p>
                </div>
              </div>
              <span className="font-mono text-base font-extrabold">
                {formatRupiah(totalCartAmount)}
              </span>
            </button>
          </div>
        </div>
      )}

      {activeModifierItem && (
        <ModifierSheet
          item={activeModifierItem}
          onClose={() => setActiveModifierItem(null)}
          onAddToCart={handleAddToCart}
        />
      )}

      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-[#FAF8F5] overflow-y-auto">
          <div className="max-w-lg mx-auto min-h-screen flex flex-col">
            <div className="bg-white border-b border-[#E7E5E4] px-4 h-14 flex items-center justify-between sticky top-0 z-10">
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#44403C]"
              >
                <ArrowLeft className="w-4 h-4" />
                Kembali ke Menu
              </button>
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-[#1C1917] text-white">
                Meja #{String(table.table_number).padStart(2, '0')}
              </span>
            </div>

            <form onSubmit={handlePlaceOrder} className="p-4 space-y-5 flex-1">
              <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <ShoppingBag className="w-4 h-4 text-[#9A3412]" />
                    Pesanan Anda ({totalCartItems} item)
                  </h2>
                </div>

                {cart.length === 0 ? (
                  <p className="text-xs text-[#78716C] py-4 text-center">
                    Keranjang kosong.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E7E5E4]">
                    {cart.map((entry) => (
                      <div key={entry.cartId} className="py-3 flex justify-between gap-3">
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

              <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-3.5">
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
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9A3412]"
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
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9A3412]"
                  />
                </div>
              </div>

              <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-3">
                <h2 className="text-sm font-bold">Metode Pembayaran</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASHIER')}
                    className={`p-3 rounded-xl border text-left space-y-1 transition-colors ${
                      paymentMethod === 'CASHIER'
                        ? 'border-[#9A3412] bg-[#9A3412]/5'
                        : 'border-[#E7E5E4] bg-white'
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
                        : 'border-[#E7E5E4] bg-white'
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
                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
                  {submitError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || cart.length === 0}
                className="w-full py-3.5 px-4 rounded-xl bg-[#9A3412] hover:bg-[#7C2D12] disabled:bg-[#D6D3D1] text-white font-bold text-sm flex items-center justify-between transition-colors"
              >
                <span>{isSubmitting ? 'Memproses Pesanan...' : 'Kirim Pesanan Sekarang'}</span>
                <span className="font-mono">{formatRupiah(totalCartAmount)}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}