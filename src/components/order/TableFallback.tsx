'use client';

import { useRouter } from 'next/navigation';
import { QrCode, UtensilsCrossed, PhoneCall } from 'lucide-react';
import { CafeTable } from '@/types/database';
import { CAFE_WA_DISPLAY, CAFE_WA_NUMBER } from '@/utils/format';

interface TableFallbackProps {
  tables: CafeTable[];
  requestedMeja?: string;
}

export default function TableFallback({ tables, requestedMeja }: TableFallbackProps) {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex flex-col justify-between px-4 py-8">
      <div className="max-w-md mx-auto w-full space-y-6">
        <div className="border border-[#E7E5E4] bg-white rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#9A3412]/10 text-[#9A3412] flex items-center justify-center">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#78716C]">
                Self-Order System
              </p>
              <h1 className="text-lg font-bold tracking-tight">Queen&apos;s Cafe</h1>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] flex items-start gap-2.5">
            <QrCode className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {requestedMeja
                  ? `Meja "${requestedMeja}" tidak ditemukan atau sedang nonaktif.`
                  : 'Nomor meja belum terdeteksi.'}
              </p>
              <p className="text-xs mt-1 text-[#B91C1C]">
                Silakan scan ulang stiker QR di meja Anda atau pilih nomor meja di bawah ini untuk melanjutkan pemesanan.
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-3">
              Pilih Nomor Meja Aktif
            </p>
            {tables.length === 0 ? (
              <p className="text-sm text-[#78716C] py-6 text-center border border-dashed border-[#D6D3D1] rounded-lg">
                Belum ada meja aktif. Hubungi kasir.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                {tables.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => router.push(`/order?meja=${t.table_number}`)}
                    className="py-3 px-2 rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] hover:border-[#9A3412] hover:bg-[#9A3412] hover:text-white transition-colors text-center"
                  >
                    <span className="block text-[10px] uppercase tracking-wider opacity-75">
                      Meja
                    </span>
                    <span className="font-mono text-base font-bold">
                      {String(t.table_number).padStart(2, '0')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-md mx-auto w-full text-center pt-6">
        <a
          href={`https://wa.me/${CAFE_WA_NUMBER}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917]"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          Butuh bantuan? WhatsApp Kasir ({CAFE_WA_DISPLAY})
        </a>
      </div>
    </div>
  );
}