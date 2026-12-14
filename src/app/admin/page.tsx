import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import {
  CafeTable,
  Category,
  MenuItem,
  ModifierGroup,
  Order,
} from '@/types/database';
import AdminDashboard from '@/components/admin/AdminDashboard';

async function AdminGate() {
  await connection();
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [
    { data: ordersData },
    { data: menuData },
    { data: categoriesData },
    { data: modifiersData },
    { data: tablesData },
  ] = await Promise.all([
    supabase
      .from('orders')
      .select(`
        *,
        order_items (*)
      `)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('menu_items')
      .select(`
        *,
        categories ( id, name ),
        menu_modifier_links (
          sort_order,
          modifier_groups ( id, name, is_required, max_select, sort_order )
        )
      `)
      .order('sort_order', { ascending: true }),
    supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('modifier_groups')
      .select(`
        *,
        modifier_options (*)
      `)
      .order('sort_order', { ascending: true }),
    supabase
      .from('tables')
      .select('*')
      .order('table_number', { ascending: true }),
  ]);

  return (
    <AdminDashboard
      userEmail={user.email ?? 'Kasir'}
      initialOrders={(ordersData ?? []) as unknown as Order[]}
      initialMenuItems={(menuData ?? []) as unknown as MenuItem[]}
      categories={(categoriesData ?? []) as Category[]}
      modifierGroups={(modifiersData ?? []) as unknown as ModifierGroup[]}
      initialTables={(tablesData ?? []) as CafeTable[]}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
          <p className="text-sm font-medium text-[#78716C]">
            Memuat Dashboard POS Queen&apos;s Cafe...
          </p>
        </div>
      }
    >
      <AdminGate />
    </Suspense>
  );
}