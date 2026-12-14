'use client';

import { useState, useEffect, useMemo } from 'react';
import { Order } from '@/types/database';
import { formatRupiah } from '@/utils/format';

interface SalesReportTabProps {
  orders: Order[];
}

export default function SalesReportTab({ orders }: SalesReportTabProps) {
  const [selectedDate, setSelectedDate] = useState<string>('');

  useEffect(() => {
    setSelectedDate(new Date().toLocaleDateString('en-CA'));
  }, []);

  const dailyOrders = useMemo(() => {
    if (!selectedDate) return [];
    return orders.filter((o) => {
      const orderDate = new Date(o.created_at).toLocaleDateString('en-CA');
      return orderDate === selectedDate;
    });
  }, [orders, selectedDate]);

  const paidOrders = dailyOrders.filter(
    (o) => o.payment_status === 'PAID' && o.order_status !== 'CANCELLED'
  );

  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const cashierRevenue = paidOrders
    .filter((o) => o.payment_method === 'CASHIER')
    .reduce((sum, o) => sum + o.total_amount, 0);
  const qrisRevenue = paidOrders
    .filter((o) => o.payment_method === 'QRIS')
    .reduce((sum, o) => sum + o.total_amount, 0);

  const bestSellers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; qty: number; revenue: number }
    >();

    paidOrders.forEach((order) => {
      (order.order_items ?? []).forEach((item) => {
        const key = item.menu_name_snapshot;
        const existing = map.get(key) ?? { name: key, qty: 0, revenue: 0 };
        existing.qty += item.quantity;
        existing.revenue += item.subtotal;
        map.set(key, existing);
      });
    });

    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [paidOrders]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Ringkasan Penjualan Harian</h2>
          <p className="text-xs text-[#78716C]">
            Menghitung seluruh transaksi berstatus Lunas (PAID)
          </p>
        </div>
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="px-3 py-2 text-xs font-mono font-bold rounded-lg border border-[#D6D3D1] bg-white"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#78716C]">Total Omzet Lunas</p>
          <p className="font-mono text-2xl font-extrabold text-[#9A3412]">
            {formatRupiah(totalRevenue)}
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#78716C]">Transaksi Berhasil</p>
          <p className="font-mono text-2xl font-extrabold text-[#1C1917]">
            {paidOrders.length}{' '}
            <span className="text-xs font-normal text-[#78716C]">order</span>
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#78716C]">Pembayaran Kasir</p>
          <p className="font-mono text-xl font-bold text-[#1C1917]">
            {formatRupiah(cashierRevenue)}
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-1">
          <p className="text-xs font-semibold text-[#78716C]">Pembayaran QRIS</p>
          <p className="font-mono text-xl font-bold text-[#1C1917]">
            {formatRupiah(qrisRevenue)}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E7E5E4] bg-[#FAF8F5]">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#44403C]">
            Menu Terlaris {selectedDate ? `(${selectedDate})` : ''}
          </h3>
        </div>
        {bestSellers.length === 0 ? (
          <p className="p-8 text-center text-xs text-[#78716C]">
            Belum ada transaksi lunas pada tanggal ini.
          </p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7E5E4] text-[11px] font-bold uppercase text-[#57534E]">
                <th className="py-2.5 px-4">Peringkat</th>
                <th className="py-2.5 px-4">Nama Menu</th>
                <th className="py-2.5 px-4 text-right">Terjual</th>
                <th className="py-2.5 px-4 text-right">Pendapatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4] text-sm">
              {bestSellers.map((row, idx) => (
                <tr key={row.name}>
                  <td className="py-2.5 px-4 font-mono text-xs font-bold text-[#78716C]">
                    #{idx + 1}
                  </td>
                  <td className="py-2.5 px-4 font-semibold">{row.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold">
                    {row.qty} porsi
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-[#9A3412]">
                    {formatRupiah(row.revenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}