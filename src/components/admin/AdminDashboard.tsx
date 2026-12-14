'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  UtensilsCrossed,
  ClipboardList,
  BookOpen,
  QrCode,
  BarChart3,
  Volume2,
  VolumeX,
  LogOut,
  BellRing,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  CafeTable,
  Category,
  MenuItem,
  ModifierGroup,
  Order,
} from '@/types/database';
import OrdersBoardTab from './OrdersBoardTab';
import MenuManagerTab from './MenuManagerTab';
import QrGeneratorTab from './QrGeneratorTab';
import SalesReportTab from './SalesReportTab';

type AdminTab = 'ORDERS' | 'MENU' | 'QR' | 'REPORT';

interface AdminDashboardProps {
  userEmail: string;
  initialOrders: Order[];
  initialMenuItems: MenuItem[];
  categories: Category[];
  modifierGroups: ModifierGroup[];
  initialTables: CafeTable[];
}

export default function AdminDashboard({
  userEmail,
  initialOrders,
  initialMenuItems,
  categories,
  modifierGroups,
  initialTables,
}: AdminDashboardProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activeTab, setActiveTab] = useState<AdminTab>('ORDERS');
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [tables, setTables] = useState<CafeTable[]>(initialTables);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [latestAlertCode, setLatestAlertCode] = useState<string | null>(null);

  const playKitchenBell = useCallback(() => {
    if (!soundEnabled || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + duration);
      };

      playTone(880, now, 0.35);
      playTone(1174.66, now + 0.16, 0.55);
    } catch {
      // Abaikan jika browser memblokir audio sebelum interaksi pengguna
    }
  }, [soundEnabled]);

  const fetchFullOrder = useCallback(
    async (orderId: string) => {
      const { data } = await supabase
        .from('orders')
        .select('*, order_items (*)')
        .eq('id', orderId)
        .single();

      if (data) {
        const fullOrder = data as unknown as Order;
        setOrders((prev) => {
          const exists = prev.some((o) => o.id === fullOrder.id);
          if (exists) {
            return prev.map((o) => (o.id === fullOrder.id ? fullOrder : o));
          }
          return [fullOrder, ...prev];
        });
      }
    },
    [supabase]
  );

  useEffect(() => {
    const channel = supabase
      .channel('admin-orders-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'orders' },
        (payload) => {
          const newOrder = payload.new as Order;
          setLatestAlertCode(
            `${newOrder.order_code} (Meja #${newOrder.table_number})`
          );
          playKitchenBell();

          setTimeout(() => {
            fetchFullOrder(newOrder.id);
          }, 350);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'orders' },
        (payload) => {
          const updated = payload.new as Order;
          setOrders((prev) =>
            prev.map((o) =>
              o.id === updated.id ? { ...o, ...updated } : o
            )
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_items' },
        (payload) => {
          const item = payload.new as { order_id: string };
          fetchFullOrder(item.order_id);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, playKitchenBell, fetchFullOrder]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const activeOrderCount = orders.filter(
    (o) => o.order_status === 'PENDING' || o.order_status === 'COOKING'
  ).length;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917]">
      <header className="bg-white border-b border-[#E7E5E4] sticky top-0 z-30 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#9A3412] text-white flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight">
                  Queen&apos;s Cafe POS
                </h1>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live
                </span>
              </div>
              <p className="text-[11px] text-[#78716C] hidden sm:block">
                Login: {userEmail}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playKitchenBell();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                soundEnabled
                  ? 'border-[#D6D3D1] bg-[#FAF8F5] text-[#1C1917]'
                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#9A3412]" />
                  <span className="hidden sm:inline">Bel Aktif</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Bel Hening</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E7E5E4] hover:bg-[#F5F5F4] text-xs font-semibold text-[#57534E]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto border-t border-[#F5F5F4]">
          <button
            type="button"
            onClick={() => setActiveTab('ORDERS')}
            className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'ORDERS'
                ? 'border-[#9A3412] text-[#9A3412]'
                : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Pesanan Masuk &amp; Dapur
            {activeOrderCount > 0 && (
              <span className="font-mono text-[11px] px-1.5 py-0.2 rounded bg-[#9A3412] text-white">
                {activeOrderCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('MENU')}
            className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'MENU'
                ? 'border-[#9A3412] text-[#9A3412]'
                : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Kelola Menu &amp; Stok ({menuItems.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('QR')}
            className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'QR'
                ? 'border-[#9A3412] text-[#9A3412]'
                : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Generator QR Meja
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('REPORT')}
            className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'REPORT'
                ? 'border-[#9A3412] text-[#9A3412]'
                : 'border-transparent text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Laporan Penjualan
          </button>
        </div>
      </header>

      {latestAlertCode && (
        <div className="bg-[#9A3412] text-white px-4 py-2.5 no-print">
          <div className="max-w-7xl mx-auto flex items-center justify-between text-xs font-semibold">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 animate-bounce" />
              <span>Pesanan baru masuk: {latestAlertCode}</span>
            </div>
            <button
              type="button"
              onClick={() => setLatestAlertCode(null)}
              className="underline opacity-90 hover:opacity-100"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'ORDERS' && (
          <OrdersBoardTab
            orders={orders}
            setOrders={setOrders}
            onTestBell={playKitchenBell}
          />
        )}

        {activeTab === 'MENU' && (
          <MenuManagerTab
            menuItems={menuItems}
            setMenuItems={setMenuItems}
            categories={categories}
            modifierGroups={modifierGroups}
          />
        )}

        {activeTab === 'QR' && (
          <QrGeneratorTab tables={tables} setTables={setTables} />
        )}

        {activeTab === 'REPORT' && <SalesReportTab orders={orders} />}
      </main>
    </div>
  );
}