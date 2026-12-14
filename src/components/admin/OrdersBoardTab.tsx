'use client';

import { useState, useMemo } from 'react';
import {
  CheckCircle2,
  ChefHat,
  Printer,
  Clock,
  XCircle,
  Bell,
  X,
  Send,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Order, OrderStatus, PaymentStatus } from '@/types/database';
import {
  buildCustomerWhatsAppUrl,
  CAFE_WA_DISPLAY,
  formatRupiah,
} from '@/utils/format';

interface OrdersBoardTabProps {
  orders: Order[];
  setOrders: React.Dispatch<React.SetStateAction<Order[]>>;
  onTestBell: () => void;
}

export default function OrdersBoardTab({
  orders,
  setOrders,
  onTestBell,
}: OrdersBoardTabProps) {
  const supabase = useMemo(() => createClient(), []);
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'COMPLETED' | 'ALL'>('ACTIVE');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);
  const [waStatusMap, setWaStatusMap] = useState<
    Record<string, 'SENDING' | 'SENT' | 'MANUAL'>
  >({});

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (statusFilter === 'ACTIVE') {
        return order.order_status === 'PENDING' || order.order_status === 'COOKING';
      }
      if (statusFilter === 'COMPLETED') {
        return order.order_status === 'COMPLETED';
      }
      return true;
    });
  }, [orders, statusFilter]);

  const triggerAutoWhatsAppReceipt = async (order: Order) => {
    if (!order.customer_wa || !order.customer_wa.trim()) return;

    setWaStatusMap((prev) => ({ ...prev, [order.id]: 'SENDING' }));
    try {
      const res = await fetch('/api/whatsapp/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: order.id }),
      });
      const result = await res.json();
      if (result.sent) {
        setWaStatusMap((prev) => ({ ...prev, [order.id]: 'SENT' }));
      } else {
        setWaStatusMap((prev) => ({ ...prev, [order.id]: 'MANUAL' }));
      }
    } catch {
      setWaStatusMap((prev) => ({ ...prev, [order.id]: 'MANUAL' }));
    }
  };

  const updateOrderFields = async (
    orderId: string,
    patch: Partial<{ payment_status: PaymentStatus; order_status: OrderStatus }>
  ) => {
    setUpdatingId(orderId);
    const targetOrder = orders.find((o) => o.id === orderId);
    const wasUnpaid = targetOrder?.payment_status !== 'PAID';

    const { error } = await supabase
      .from('orders')
      .update(patch)
      .eq('id', orderId);

    if (!error) {
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o))
      );

      // Kirim struk WA otomatis saat status berubah menjadi PAID dan nomor WA diisi
      if (
        patch.payment_status === 'PAID' &&
        wasUnpaid &&
        targetOrder?.customer_wa
      ) {
        triggerAutoWhatsAppReceipt({ ...targetOrder, ...patch });
      }
    }
    setUpdatingId(null);
  };

  const handlePrintThermal = (order: Order) => {
    setReceiptOrder(order);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('ACTIVE')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              statusFilter === 'ACTIVE'
                ? 'bg-[#1C1917] text-white'
                : 'bg-white border border-[#E7E5E4] text-[#57534E]'
            }`}
          >
            Antrean Aktif (
            {
              orders.filter(
                (o) => o.order_status === 'PENDING' || o.order_status === 'COOKING'
              ).length
            }
            )
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('COMPLETED')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              statusFilter === 'COMPLETED'
                ? 'bg-[#1C1917] text-white'
                : 'bg-white border border-[#E7E5E4] text-[#57534E]'
            }`}
          >
            Selesai Diantar
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-[#1C1917] text-white'
                : 'bg-white border border-[#E7E5E4] text-[#57534E]'
            }`}
          >
            Semua Riwayat
          </button>
        </div>

        <button
          type="button"
          onClick={onTestBell}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F5F4] text-xs font-semibold text-[#1C1917]"
        >
          <Bell className="w-3.5 h-3.5 text-[#9A3412]" />
          Tes Bunyi Bel
        </button>
      </div>

      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-12 text-center space-y-1 no-print">
          <p className="text-sm font-bold text-[#1C1917]">
            Tidak ada pesanan pada tampilan ini
          </p>
          <p className="text-xs text-[#78716C]">
            Pesanan baru dari meja pelanggan akan muncul otomatis di sini dalam &lt;1 detik.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 no-print">
          {filteredOrders.map((order) => {
            const isPaid = order.payment_status === 'PAID';
            const timeStr = new Date(order.created_at).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            });
            const customerWaUrl = buildCustomerWhatsAppUrl(order);
            const waState = waStatusMap[order.id];

            return (
              <div
                key={order.id}
                className="bg-white border border-[#E7E5E4] rounded-xl flex flex-col justify-between overflow-hidden"
              >
                <div>
                  <div className="p-4 border-b border-[#E7E5E4] bg-[#FAF8F5] flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-extrabold px-2.5 py-1 rounded bg-[#1C1917] text-white">
                          MEJA {String(order.table_number).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            isPaid
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isPaid ? 'LUNAS' : 'BELUM BAYAR'} ({order.payment_method})
                        </span>
                      </div>
                      <p className="font-mono text-xs font-bold text-[#9A3412] mt-2">
                        {order.order_code} • <span className="text-[#57534E]">{timeStr}</span>
                      </p>
                      <p className="text-sm font-bold text-[#1C1917]">
                        Pemesan: {order.customer_name}
                      </p>
                      {order.customer_wa && (
                        <p className="text-[11px] font-mono text-[#57534E] mt-0.5">
                          WA: {order.customer_wa}
                          {waState === 'SENT' && (
                            <span className="ml-1.5 font-sans font-bold text-emerald-700">
                              ✓ Struk terkirim
                            </span>
                          )}
                          {waState === 'SENDING' && (
                            <span className="ml-1.5 font-sans text-amber-700">
                              Mengirim struk...
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handlePrintThermal(order)}
                      title="Cetak Struk Thermal 58mm"
                      className="p-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F5F4] text-[#44403C]"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 divide-y divide-[#E7E5E4]">
                    {(order.order_items ?? []).map((item) => (
                      <div key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-base font-bold text-[#1C1917]">
                            <span className="font-mono text-[#9A3412] mr-1.5">
                              {item.quantity}x
                            </span>
                            {item.menu_name_snapshot}
                          </p>
                          <span className="font-mono text-xs text-[#57534E] shrink-0">
                            {formatRupiah(item.subtotal)}
                          </span>
                        </div>
                        {item.selected_modifiers && item.selected_modifiers.length > 0 && (
                          <p className="text-xs font-semibold text-[#44403C] mt-0.5 pl-6">
                            {item.selected_modifiers.map((m) => m.option_name).join(' • ')}
                          </p>
                        )}
                        {item.item_notes && (
                          <p className="text-xs font-medium text-[#B91C1C] mt-0.5 pl-6">
                            Catatan: {item.item_notes}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-4 border-t border-[#E7E5E4] bg-[#FAF8F5] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#57534E]">Total Tagihan</span>
                    <span className="font-mono text-base font-extrabold text-[#1C1917]">
                      {formatRupiah(order.total_amount)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {!isPaid && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() =>
                          updateOrderFields(order.id, { payment_status: 'PAID' })
                        }
                        className="col-span-2 py-2.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Konfirmasi Bayar (Lunas)
                      </button>
                    )}

                    {isPaid && customerWaUrl && (
                      <a
                        href={customerWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-2 py-2 px-3 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {waState === 'SENT'
                          ? 'Kirim Ulang Struk ke WA Pelanggan'
                          : 'Kirim Struk ke WA Pelanggan'}
                      </a>
                    )}

                    {order.order_status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() =>
                          updateOrderFields(order.id, { order_status: 'COOKING' })
                        }
                        className="py-2.5 px-3 rounded-lg bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ChefHat className="w-4 h-4" />
                        Mulai Masak
                      </button>
                    )}

                    {order.order_status === 'COOKING' && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() =>
                          updateOrderFields(order.id, {
                            order_status: 'COMPLETED',
                            payment_status: 'PAID',
                          })
                        }
                        className="col-span-2 py-2.5 px-3 rounded-lg bg-[#1C1917] hover:bg-[#292524] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Clock className="w-4 h-4" />
                        Selesai / Siap Diantar
                      </button>
                    )}

                    {order.order_status === 'PENDING' && (
                      <button
                        type="button"
                        disabled={updatingId === order.id}
                        onClick={() => {
                          if (window.confirm(`Batalkan pesanan ${order.order_code}?`)) {
                            updateOrderFields(order.id, { order_status: 'CANCELLED' });
                          }
                        }}
                        className="py-2.5 px-3 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#FEF2F2] hover:text-[#B91C1C] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {receiptOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-xl border border-[#E7E5E4] max-w-xs w-full p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-2">
              <span className="text-xs font-bold">Pratinjau Struk Thermal 58mm</span>
              <button
                type="button"
                onClick={() => setReceiptOrder(null)}
                className="p-1 text-[#78716C] hover:text-[#1C1917]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div id="thermal-receipt-print" className="font-mono text-xs space-y-2 text-black">
              <div className="text-center border-b border-dashed border-black pb-2">
                <p className="font-bold text-sm">QUEEN&apos;S CAFE</p>
                <p>WA: {CAFE_WA_DISPLAY}</p>
              </div>
              <div className="border-b border-dashed border-black pb-2 space-y-0.5">
                <p>Order : {receiptOrder.order_code}</p>
                <p>Meja  : Meja {receiptOrder.table_number}</p>
                <p>Nama  : {receiptOrder.customer_name}</p>
                <p>Bayar : {receiptOrder.payment_method} ({receiptOrder.payment_status})</p>
              </div>
              <div className="border-b border-dashed border-black pb-2 space-y-1.5">
                {(receiptOrder.order_items ?? []).map((item) => (
                  <div key={item.id}>
                    <div className="flex justify-between">
                      <span>
                        {item.quantity}x {item.menu_name_snapshot}
                      </span>
                      <span>{formatRupiah(item.subtotal)}</span>
                    </div>
                    {item.selected_modifiers?.length > 0 && (
                      <p className="text-[10px] pl-3">
                        ({item.selected_modifiers.map((m) => m.option_name).join(', ')})
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-bold text-sm pt-1">
                <span>TOTAL</span>
                <span>{formatRupiah(receiptOrder.total_amount)}</span>
              </div>
              <p className="text-center text-[10px] pt-2">
                Terima kasih atas kunjungan Anda!
              </p>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="w-full py-2.5 rounded-lg bg-[#1C1917] text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              Cetak Sekarang
            </button>
          </div>
        </div>
      )}
    </div>
  );
}