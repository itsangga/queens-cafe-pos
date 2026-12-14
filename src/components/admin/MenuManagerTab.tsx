'use client';

import { useState, useMemo } from 'react';
import { Search, Plus, Pencil, Trash2, Check, X, SlidersHorizontal } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { Category, MenuItem, ModifierGroup, ModifierOption } from '@/types/database';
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
  const [groups, setGroups] = useState<ModifierGroup[]>(modifierGroups);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');

  // State Edit Harga Cepat (Inline)
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');

  // State Modal Tambah Menu Baru
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPrice, setNewPrice] = useState('8000');
  const [newCategoryId, setNewCategoryId] = useState(categories[0]?.id ?? '');
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [savingNew, setSavingNew] = useState(false);

  // State Modal Edit Menu Lengkap
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editPrice, setEditPrice] = useState('0');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editAvailable, setEditAvailable] = useState(true);
  const [editGroupIds, setEditGroupIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // State Modal Kelola Grup Varian & Opsi
  const [isVariantModalOpen, setIsVariantModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupRequired, setNewGroupRequired] = useState(true);
  const [newGroupMax, setNewGroupMax] = useState('1');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [optionDrafts, setOptionDrafts] = useState<
    Record<string, { name: string; extra_price: string }>
  >({});

  const filtered = useMemo(() => {
    return menuItems.filter((m) => {
      const matchCat = catFilter === 'ALL' || m.category_id === catFilter;
      const matchText = m.name.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchText;
    });
  }, [menuItems, catFilter, search]);

  const buildModifierLinksState = (groupIds: string[]) => {
    return groupIds
      .map((gid, idx) => {
        const grp = groups.find((g) => g.id === gid);
        return grp ? { sort_order: idx + 1, modifier_groups: grp } : null;
      })
      .filter(
        (x): x is { sort_order: number; modifier_groups: ModifierGroup } =>
          x !== null
      );
  };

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

      const newMenuRecord: MenuItem = {
        ...(created as unknown as MenuItem),
        menu_modifier_links: buildModifierLinksState(selectedGroupIds),
      };

      setMenuItems((prev) => [...prev, newMenuRecord]);
      setNewName('');
      setNewDesc('');
      setNewPrice('8000');
      setSelectedGroupIds([]);
      setIsAddOpen(false);
    }
    setSavingNew(false);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditDesc(item.description ?? '');
    setEditPrice(String(item.price));
    setEditCategoryId(item.category_id);
    setEditAvailable(item.is_available);

    const linkedIds = (item.menu_modifier_links ?? [])
      .map((l) => l.modifier_groups?.id)
      .filter((id): id is string => Boolean(id));
    setEditGroupIds(linkedIds);
  };

  const handleUpdateMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editName.trim() || !editCategoryId) return;
    setSavingEdit(true);

    const priceNum = Math.max(0, parseInt(editPrice, 10) || 0);

    const { data: updated, error } = await supabase
      .from('menu_items')
      .update({
        category_id: editCategoryId,
        name: editName.trim(),
        description: editDesc.trim() || null,
        price: priceNum,
        is_available: editAvailable,
      })
      .eq('id', editingItem.id)
      .select('*, categories ( id, name )')
      .single();

    if (!error && updated) {
      await supabase
        .from('menu_modifier_links')
        .delete()
        .eq('menu_item_id', editingItem.id);

      if (editGroupIds.length > 0) {
        const linksPayload = editGroupIds.map((gid, idx) => ({
          menu_item_id: editingItem.id,
          modifier_group_id: gid,
          sort_order: idx + 1,
        }));
        await supabase.from('menu_modifier_links').insert(linksPayload);
      }

      const updatedRecord: MenuItem = {
        ...(updated as unknown as MenuItem),
        menu_modifier_links: buildModifierLinksState(editGroupIds),
      };

      setMenuItems((prev) =>
        prev.map((m) => (m.id === editingItem.id ? updatedRecord : m))
      );
      setEditingItem(null);
    }

    setSavingEdit(false);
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

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);

    const maxSel = Math.max(1, parseInt(newGroupMax, 10) || 1);
    const { data, error } = await supabase
      .from('modifier_groups')
      .insert({
        name: newGroupName.trim(),
        is_required: newGroupRequired,
        max_select: maxSel,
        sort_order: groups.length + 1,
      })
      .select('*')
      .single();

    if (!error && data) {
      setGroups((prev) => [
        ...prev,
        { ...(data as ModifierGroup), modifier_options: [] },
      ]);
      setNewGroupName('');
      setNewGroupMax('1');
    }
    setCreatingGroup(false);
  };

  const handleAddOption = async (groupId: string) => {
    const draft = optionDrafts[groupId];
    if (!draft || !draft.name.trim()) return;

    const extra = Math.max(0, parseInt(draft.extra_price || '0', 10) || 0);
    const targetGroup = groups.find((g) => g.id === groupId);
    const sortOrder = (targetGroup?.modifier_options?.length ?? 0) + 1;

    const { data, error } = await supabase
      .from('modifier_options')
      .insert({
        group_id: groupId,
        name: draft.name.trim(),
        extra_price: extra,
        sort_order: sortOrder,
      })
      .select('*')
      .single();

    if (!error && data) {
      const newOpt = data as ModifierOption;
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? { ...g, modifier_options: [...(g.modifier_options ?? []), newOpt] }
            : g
        )
      );
      setOptionDrafts((prev) => ({
        ...prev,
        [groupId]: { name: '', extra_price: '0' },
      }));
    }
  };

  const handleDeleteOption = async (groupId: string, optionId: string) => {
    const { error } = await supabase
      .from('modifier_options')
      .delete()
      .eq('id', optionId);

    if (!error) {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === groupId
            ? {
                ...g,
                modifier_options: (g.modifier_options ?? []).filter(
                  (o) => o.id !== optionId
                ),
              }
            : g
        )
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar Pencarian, Kelola Varian & Tambah Menu */}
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVariantModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#FAF8F5] text-[#1C1917] text-xs font-bold transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#9A3412]" />
            Kelola Varian &amp; Toping
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9A3412] hover:bg-[#7C2D12] text-white text-xs font-bold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah Menu Baru
          </button>
        </div>
      </div>

      {/* Tabel Daftar Menu */}
      <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                <th className="py-3 px-4">Nama Menu</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Harga (Klik untuk Edit Cepat)</th>
                <th className="py-3 px-4">Status Stok</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E5E4] text-sm">
              {filtered.map((item) => {
                const isEditingPrice = editingPriceId === item.id;
                const modifierCount = item.menu_modifier_links?.length ?? 0;

                return (
                  <tr key={item.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <p className="font-bold text-[#1C1917]">{item.name}</p>
                        {modifierCount > 0 && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FAF8F5] border border-[#E7E5E4] text-[#57534E]">
                            {modifierCount} varian
                          </span>
                        )}
                      </div>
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
                      {isEditingPrice ? (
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
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#44403C] hover:text-[#9A3412] hover:bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg transition-colors"
                          title="Edit detail menu"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMenu(item)}
                          className="p-1.5 text-[#A8A29E] hover:text-[#B91C1C] rounded-lg transition-colors"
                          title="Hapus menu"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Menu Baru */}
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
                  placeholder="Contoh: Indomie Goreng Spesial"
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
                  {groups.map((g) => {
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

      {/* Modal Edit Menu Lengkap */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateMenu}
            className="bg-white border border-[#E7E5E4] rounded-2xl max-w-md w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                  Edit Detail Menu
                </p>
                <h3 className="text-base font-bold text-[#1C1917]">
                  {editingItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-[#78716C] hover:text-[#1C1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori</label>
                <select
                  value={editCategoryId}
                  onChange={(e) => setEditCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1] bg-white"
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
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Harga (Rp)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Deskripsi Singkat</label>
                <input
                  type="text"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Keterangan menu..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D6D3D1]"
                />
              </div>

              <div className="pt-1">
                <label className="flex items-center justify-between p-3 rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] cursor-pointer">
                  <span className="text-xs font-semibold text-[#1C1917]">
                    Status Ketersediaan Stok
                  </span>
                  <input
                    type="checkbox"
                    checked={editAvailable}
                    onChange={(e) => setEditAvailable(e.target.checked)}
                    className="w-4 h-4 accent-[#9A3412]"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Grup Varian &amp; Toping Terhubung
                </label>
                <div className="max-h-40 overflow-y-auto border border-[#E7E5E4] rounded-lg p-2.5 space-y-1.5">
                  {groups.map((g) => {
                    const checked = editGroupIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className="flex items-center gap-2 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEditGroupIds((prev) =>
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
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-lg border border-[#D6D3D1] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg bg-[#1C1917] hover:bg-[#292524] text-white text-xs font-bold"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Kelola Grup Varian & Toping */}
      {isVariantModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E7E5E4] rounded-2xl max-w-2xl w-full p-5 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E7E5E4] pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                  Master Opsi Menu
                </p>
                <h3 className="text-base font-bold text-[#1C1917]">
                  Kelola Grup Varian &amp; Toping
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsVariantModalOpen(false)}
                className="p-1 text-[#78716C] hover:text-[#1C1917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Buat Grup Baru */}
            <form
              onSubmit={handleCreateGroup}
              className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E7E5E4] grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold mb-1">
                  Nama Grup Varian Baru
                </label>
                <input
                  type="text"
                  required
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Contoh: Varian Rasa Indomie"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#D6D3D1] bg-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold mb-1">
                  Maks. Pilihan
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={newGroupMax}
                  onChange={(e) => setNewGroupMax(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[#D6D3D1] bg-white"
                />
              </div>

              <div className="sm:col-span-2 flex items-center h-8">
                <label className="flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newGroupRequired}
                    onChange={(e) => setNewGroupRequired(e.target.checked)}
                    className="accent-[#9A3412]"
                  />
                  <span>Wajib</span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={creatingGroup}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#9A3412] text-white text-xs font-bold"
                >
                  {creatingGroup ? '...' : '+ Grup'}
                </button>
              </div>
            </form>

            {/* Daftar Grup & Opsi di Dalamnya */}
            <div className="overflow-y-auto space-y-3 pr-1 flex-1">
              {groups.map((group) => {
                const draft = optionDrafts[group.id] ?? {
                  name: '',
                  extra_price: '0',
                };
                return (
                  <div
                    key={group.id}
                    className="border border-[#E7E5E4] rounded-xl p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-[#1C1917]">
                          {group.name}
                        </h4>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#FAF8F5] border border-[#E7E5E4] text-[#57534E]">
                          {group.is_required ? 'Wajib' : 'Opsional'} • Maks {group.max_select}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(group.modifier_options ?? []).map((opt) => (
                        <span
                          key={opt.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] text-xs"
                        >
                          <span className="font-medium">{opt.name}</span>
                          {opt.extra_price > 0 && (
                            <span className="font-mono text-[11px] text-[#9A3412]">
                              +{formatRupiah(opt.extra_price)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteOption(group.id, opt.id)}
                            className="text-[#A8A29E] hover:text-[#B91C1C]"
                            title="Hapus opsi"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setOptionDrafts((prev) => ({
                            ...prev,
                            [group.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        placeholder="Nama opsi baru (misal: Indomie Tori Kara)..."
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[#D6D3D1]"
                      />
                      <input
                        type="number"
                        min={0}
                        value={draft.extra_price}
                        onChange={(e) =>
                          setOptionDrafts((prev) => ({
                            ...prev,
                            [group.id]: { ...draft, extra_price: e.target.value },
                          }))
                        }
                        placeholder="Harga +"
                        className="w-24 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-[#D6D3D1]"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddOption(group.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#1C1917] text-white text-xs font-bold"
                      >
                        + Opsi
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}