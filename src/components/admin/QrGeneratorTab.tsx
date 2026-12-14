'use client';

import { useState, useMemo } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Download, Printer, PlusCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { CafeTable } from '@/types/database';

interface QrGeneratorTabProps {
  tables: CafeTable[];
  setTables: React.Dispatch<React.SetStateAction<CafeTable[]>>;
}

export default function QrGeneratorTab({
  tables,
  setTables,
}: QrGeneratorTabProps) {
  const supabase = useMemo(() => createClient(), []);
  const [targetCount, setTargetCount] = useState<number>(tables.length || 15);
  const [syncing, setSyncing] = useState(false);

  const baseUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

  const handleSyncTables = async () => {
    const count = Math.min(50, Math.max(1, targetCount));
    setSyncing(true);

    const existingNums = new Set(tables.map((t) => t.table_number));
    const toInsert = [];

    for (let i = 1; i <= count; i++) {
      if (!existingNums.has(i)) {
        toInsert.push({
          table_number: i,
          qr_slug: `meja-${i}`,
          is_active: true,
        });
      }
    }

    if (toInsert.length > 0) {
      const { data } = await supabase
        .from('tables')
        .insert(toInsert)
        .select('*');

      if (data) {
        setTables((prev) =>
          [...prev, ...(data as CafeTable[])].sort(
            (a, b) => a.table_number - b.table_number
          )
        );
      }
    }
    setSyncing(false);
  };

  const downloadPng = (tableNumber: number) => {
    const canvas = document.getElementById(
      `qr-canvas-${tableNumber}`
    ) as HTMLCanvasElement | null;
    if (!canvas) return;

    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `QR-Queens-Cafe-Meja-${tableNumber}.png`;
    link.click();
  };

  const visibleTables = tables.slice(0, targetCount);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
              Jumlah Meja Ditampilkan
            </label>
            <div className="flex items-center gap-2 mt-1">
              <input
                type="number"
                min={1}
                max={50}
                value={targetCount}
                onChange={(e) =>
                  setTargetCount(Math.max(1, parseInt(e.target.value, 10) || 1))
                }
                className="w-24 px-3 py-1.5 font-mono text-sm font-bold rounded-lg border border-[#D6D3D1]"
              />
              {targetCount > tables.length && (
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handleSyncTables}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#9A3412] text-white text-xs font-bold"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  {syncing ? 'Menyimpan...' : `Aktifkan Meja 1–${targetCount}`}
                </button>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1C1917] hover:bg-[#292524] text-white text-xs font-bold"
        >
          <Printer className="w-4 h-4" />
          Print Semua QR Meja (PDF / A4)
        </button>
      </div>

      <div
        id="qr-sheets-print"
        className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4"
      >
        {visibleTables.map((table) => {
          const orderUrl = `${baseUrl}/order?meja=${table.table_number}`;
          return (
            <div
              key={table.id}
              className="bg-white border-2 border-[#1C1917] rounded-xl p-5 flex flex-col items-center text-center justify-between space-y-3 break-inside-avoid"
            >
              <div className="space-y-0.5">
                <p className="text-xs font-extrabold tracking-widest uppercase text-[#9A3412]">
                  QUEEN&apos;S CAFE
                </p>
                <h3 className="font-mono text-xl font-black text-[#1C1917]">
                  MEJA {table.table_number}
                </h3>
              </div>

              <div className="p-2.5 bg-white border border-[#E7E5E4] rounded-lg">
                <QRCodeCanvas
                  id={`qr-canvas-${table.table_number}`}
                  value={orderUrl}
                  size={164}
                  level="M"
                />
              </div>

              <div className="space-y-1">
                <p className="text-xs font-bold text-[#1C1917]">
                  Scan untuk Pesan
                </p>
                <p className="font-mono text-[10px] text-[#78716C] break-all">
                  {orderUrl}
                </p>
              </div>

              <button
                type="button"
                onClick={() => downloadPng(table.table_number)}
                className="w-full py-2 px-3 rounded-lg border border-[#D6D3D1] hover:bg-[#FAF8F5] text-xs font-semibold flex items-center justify-center gap-1.5 no-print"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}