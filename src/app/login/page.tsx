'use client';

import { useState } from 'react';
import { UtensilsCrossed, Lock, Mail, AlertCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function LoginPage() {
  const supabase = createClient();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setErrorMsg(`Gagal masuk: ${error.message}`);
      setLoading(false);
      return;
    }

    if (data.session) {
      window.location.href = '/admin';
    } else {
      setErrorMsg('Sesi tidak terbentuk. Pastikan akun sudah terkonfirmasi di Supabase.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1C1917] flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white border border-[#E7E5E4] rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#9A3412] text-white flex items-center justify-center">
            <UtensilsCrossed className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              POS &amp; Kitchen System
            </p>
            <h1 className="text-lg font-bold tracking-tight">Queen&apos;s Cafe</h1>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#44403C] mb-1.5">
              Email Kasir / Admin
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@queenscafe.id"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9A3412]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#44403C] mb-1.5">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:border-[#9A3412]"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#A8A29E] text-white font-semibold text-sm transition-colors"
          >
            {loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}