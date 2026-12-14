'use client';

import { useState, useMemo } from 'react';
import { Search, Plus, Trash2, Check, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Category, MenuItem, ModifierGroup } from '@/types/database';
import { formatRupiah } from '@/utils/format';

interface MenuManagerTabProps {
  menuItems: MenuItem[];
  setMenuItems: React.Dispatch<React.SetStateAction<MenuItem[]>>;
  categories: Category[];
  modifierGroups: ModifierGroup[];
}

export default function MenuManagerTab({
  menuItems,
  setMenuItems,
  categories,
  modifierGroups,
}: MenuManagerTabProps) {
  const supabase = useMemo(() => createClient(), []);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');

  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrice, setNewPrice] = useState('8000');
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id ?? '');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [savingNew, setSavingNew] = useState(false);

  const filtered = useMemo(() => {
    return menuItems.filter((m) => {
      const matchCat = catFilter === 'ALL' || m.category_id === catFilter;
      const matchText = m.name.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchText;
    });
  }, [menuItems, catFilter, search]);

  const toggleStock = async (item: MenuItem) => {
    const nextVal = !item.is_available;
    setMenuItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_available: nextVal } : m))
    );

    const { error } = await supabase
      .from('menu_items')
      .update({ is_available: nextVal })
      .eq('id', item.id);

    if (error) {
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: item.is_available } : m
        )
      );
    }
  };

  const saveInlinePrice = async (itemId: string) => {
    const parsed = parseInt(priceDraft, 10);
    if (isNaN(parsed) || parsed < 0) {
      setEditingPriceId(null);
      return;
    }

    const { error } = await supabase
      .from('menu_items')
      .update({ price: parsed })
      .eq('id', itemId);

    if (!error) {
      setMenuItems((prev) =>
        prev.map((m) => (m.id === itemId ? { ...m, price: parsed } : m))
      );
    }
    setEditingPriceId(null);
  };

  const handleCreateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newCategoryId) return;
    setSavingNew(true);

    const priceNum = Math.max(0, parseInt(newPrice, 10) || 0);
    const { data: created, error } = await supabase
      .from('menu_items')
      .insert({
        category_id: newCategoryId,
        name: newName.trim(),
        description: newDesc.trim() || null,
        price: priceNum,
        is_available: true,
        sort_order: menuItems.length + 1,
      })
      .select('*, categories ( id, name )')
      .single();

    if (!error && created) {
      if (selectedGroupIds.length > 0) {
        const linksPayload = selectedGroupIds.map((gid, idx) => ({
          menu_item_id: created.id,
          modifier_group_id: gid,
          sort_order: idx + 1,
        }));
        await supabase.from('menu_modifier_links').insert(linksPayload);
      }

      setMenuItems((prev) => [...prev, created as unknown as MenuItem]);
      setNewName('');
      setNewDesc('');
      setNewPrice('8000');
      setSelectedGroupIds([]);
      setIsAddOpen(false);
    }
    setSavingNew(false);
  };

  const handleDeleteMenu = async (item: MenuItem) => {
    if (!window.confirm(`Hapus menu "${item.name}" secara permanen?`)) return;
    const { error } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', item.id);

    if (!error) {
      setMenuItems((prev) => prev.filter((m) => m.id !== item.id));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama menu..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#D6D3D1] bg-white focus:outline-none focus:border-[#9A3412]"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#D6D3D1] bg-white"
          >
            <option value="ALL">Semua Kategori ({menuItems.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setIsAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs font-bold transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah Menu Baru
        </button>
      </div>

      <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                <th className="py-3 px-4">Nama Menu</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Harga (Klik untuk Edit)</th>
                <th className="py-3 px-4">Status Stok</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4] text-sm">
              {filtered.map((item) => {
                const isEditing = editingPriceId === item.id;
                return (
                  <tr key={item.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#1C1917]">{item.name}</p>
                      {item.description && (
                        <p className="text-xs text-[#78716C] line-clamp-1">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-xs font-medium px-2 py-0.5 rounded bg-[#F5F5F4] text-[#44403C]">
                        {item.categories?.name ?? '-'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            autoFocus
                            value={priceDraft}
                            onChange={(e) => setPriceDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlinePrice(item.id);
                              if (e.key === 'Escape') setEditingPriceId(null);
                            }}
                            className="w-24 px-2 py-1 font-mono text-xs border border-[#9A3412] rounded bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => saveInlinePrice(item.id)}
                            className="p-1 rounded bg-emerald-600 text-white"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPriceId(null)}
                            className="p-1 rounded bg-[#E7E5E4] text-[#44403C]"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceId(item.id);
                            setPriceDraft(String(item.price));
                          }}
                          className="font-mono text-xs font-bold text-[#9A3412] hover:underline"
                        >
                          {formatRupiah(item.price)}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleStock(item)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
                          item.is_available
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            item.is_available ? 'bg-emerald-600' : 'bg-[#B91C1C]'
                          }`}
                        />
                        {item.is_available ? 'Tersedia' : 'Habis'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteMenu(item)}
                        className="p-1.5 text-[#A8A29E] hover:text-[#B91C1C] rounded"
                        title="Hapus menu"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateMenu}
            className="bg-white border border-[#E7E5E4] rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-3">
              <h3 className="text-base font-bold">Tambah Menu Queen&apos;s Cafe</h3>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="p-1 text-[#78716C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori</label>
                <select
                  value={newCategoryId}
                  onChange={(e) => setNewCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Nama Menu</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Kopi Susu Gula Aren"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Harga (Rp)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Deskripsi Singkat</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Keterangan menu..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Hubungkan Grup Varian &amp; Toping
                </label>
                <div className="max-h-36 overflow-y-auto border border-[#E7E5E4] rounded-lg p-2.5 space-y-1.5">
                  {modifierGroups.map((g) => {
                    const checked = selectedGroupIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedGroupIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== g.id)
                                : [...prev, g.id]
                            )
                          }
                        />
                        <span>{g.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#D6D3D1] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingNew}
                className="px-4 py-2 rounded-lg bg-[#9A3412] text-white text-xs font-bold"
              >
                {savingNew ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}