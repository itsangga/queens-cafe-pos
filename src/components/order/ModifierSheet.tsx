'use client';

import { useState, useMemo } from 'react';
import { X, Minus, Plus, Check } from 'lucide-react';
import {
  MenuItem,
  ModifierGroup,
  ModifierOption,
  SelectedModifierSnapshot,
} from '@/types/database';
import { formatRupiah } from '@/utils/format';

interface ModifierSheetProps {
  item: MenuItem;
  onClose: () => void;
  onAddToCart: (payload: {
    menuItem: MenuItem;
    quantity: number;
    selectedModifiers: SelectedModifierSnapshot[];
    notes: string;
    unitTotalPrice: number;
  }) => void;
}

export default function ModifierSheet({
  item,
  onClose,
  onAddToCart,
}: ModifierSheetProps) {
  const groups: ModifierGroup[] = useMemo(() => {
    const links = item.menu_modifier_links ?? [];
    return [...links]
      .filter((l) => Boolean(l.modifier_groups))
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((l) => ({
        ...l.modifier_groups,
        modifier_options: [...(l.modifier_groups.modifier_options ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order
        ),
      }));
  }, [item]);

  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>(() => {
    const initial: Record<string, string[]> = {};
    groups.forEach((g) => {
      if (g.is_required && g.modifier_options.length === 1) {
        initial[g.id] = [g.modifier_options[0].id];
      }
    });
    return initial;
  });

  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  const toggleOption = (group: ModifierGroup, option: ModifierOption) => {
    setSelectedMap((prev) => {
      const current = prev[group.id] ?? [];
      if (group.max_select === 1) {
        return { ...prev, [group.id]: [option.id] };
      }
      const exists = current.includes(option.id);
      if (exists) {
        return { ...prev, [group.id]: current.filter((id) => id !== option.id) };
      }
      if (current.length >= group.max_select) {
        return prev;
      }
      return { ...prev, [group.id]: [...current, option.id] };
    });
  };

  const isValid = useMemo(() => {
    return groups.every((g) => {
      if (!g.is_required) return true;
      return (selectedMap[g.id]?.length ?? 0) >= 1;
    });
  }, [groups, selectedMap]);

  const selectedSnapshots: SelectedModifierSnapshot[] = useMemo(() => {
    const result: SelectedModifierSnapshot[] = [];
    groups.forEach((g) => {
      const pickedIds = selectedMap[g.id] ?? [];
      g.modifier_options.forEach((opt) => {
        if (pickedIds.includes(opt.id)) {
          result.push({
            group_name: g.name,
            option_name: opt.name,
            extra_price: opt.extra_price,
          });
        }
      });
    });
    return result;
  }, [groups, selectedMap]);

  const extraTotal = selectedSnapshots.reduce((sum, m) => sum + m.extra_price, 0);
  const unitTotalPrice = item.price + extraTotal;
  const grandSubtotal = unitTotalPrice * quantity;

  const handleSubmit = () => {
    if (!isValid) return;
    onAddToCart({
      menuItem: item,
      quantity,
      selectedModifiers: selectedSnapshots,
      notes: notes.trim(),
      unitTotalPrice,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px]">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col border border-[#E7E5E4] shadow-xl">
        <div className="flex items-start justify-between p-4 border-b border-[#E7E5E4]">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
              {item.categories?.name ?? 'Menu'}
            </span>
            <h3 className="text-lg font-bold text-[#1C1917] leading-snug">
              {item.name}
            </h3>
            <p className="font-mono text-sm font-semibold text-[#44403C] mt-0.5">
              {formatRupiah(item.price)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-lg text-[#78716C] hover:bg-[#F5F5F4] hover:text-[#1C1917]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-5 flex-1">
          {item.description && (
            <p className="text-xs text-[#57534E] leading-relaxed">
              {item.description}
            </p>
          )}

          {groups.map((group) => {
            const picked = selectedMap[group.id] ?? [];
            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-[#1C1917]">
                      {group.name}
                    </h4>
                    <p className="text-[11px] text-[#78716C]">
                      {group.max_select === 1
                        ? 'Pilih 1 opsi'
                        : `Opsional, maksimal ${group.max_select} pilihan`}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                      group.is_required
                        ? picked.length > 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                        : 'bg-[#F5F5F4] text-[#57534E]'
                    }`}
                  >
                    {group.is_required
                      ? picked.length > 0
                        ? 'Terpilih'
                        : 'Wajib'
                      : 'Opsional'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2">
                  {group.modifier_options.map((opt) => {
                    const isChecked = picked.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleOption(group, opt)}
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                          isChecked
                            ? 'border-[#9A3412] bg-[#9A3412]/5 text-[#1C1917]'
                            : 'border-[#E7E5E4] bg-white hover:border-[#D6D3D1] text-[#44403C]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-4 h-4 flex items-center justify-center border ${
                              group.max_select === 1 ? 'rounded-full' : 'rounded'
                            } ${
                              isChecked
                                ? 'border-[#9A3412] bg-[#9A3412] text-white'
                                : 'border-[#A8A29E]'
                            }`}
                          >
                            {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <span className="text-sm font-medium">{opt.name}</span>
                        </div>
                        <span className="font-mono text-xs text-[#57534E]">
                          {opt.extra_price > 0
                            ? `+${formatRupiah(opt.extra_price)}`
                            : 'Gratis'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-semibold text-[#44403C]">
              Catatan Tambahan (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Es batu sedikit, tanpa daun bawang..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1] bg-[#FAF8F5] focus:outline-none focus:border-[#9A3412]"
            />
          </div>
        </div>

        <div className="p-4 border-t border-[#E7E5E4] bg-[#FAF8F5] flex items-center gap-3">
          <div className="flex items-center border border-[#D6D3D1] bg-white rounded-lg">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="p-2.5 text-[#57534E] hover:text-[#1C1917]"
              aria-label="Kurangi jumlah"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="w-8 text-center font-mono text-sm font-bold">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="p-2.5 text-[#57534E] hover:text-[#1C1917]"
              aria-label="Tambah jumlah"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={!isValid}
            onClick={handleSubmit}
            className={`flex-1 py-3 px-4 rounded-lg font-semibold text-sm flex items-center justify-between transition-colors ${
              isValid
                ? 'bg-[#9A3412] hover:bg-[#7C2D12] text-white'
                : 'bg-[#E7E5E4] text-[#A8A29E] cursor-not-allowed'
            }`}
          >
            <span>{isValid ? 'Tambah ke Keranjang' : 'Pilih Varian Wajib'}</span>
            <span className="font-mono">{formatRupiah(grandSubtotal)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}