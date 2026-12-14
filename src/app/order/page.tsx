import { Suspense } from 'react';
import { connection } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { CafeTable, Category, MenuItem } from '@/types/database';
import OrderClient from '@/components/order/OrderClient';
import TableFallback from '@/components/order/TableFallback';

interface OrderPageProps {
  searchParams: Promise<{ meja?: string }>;
}

async function OrderContent({ searchParams }: OrderPageProps) {
  await connection();
  const params = await searchParams;
  const supabase = await createServerSupabaseClient();

  const { data: activeTables } = await supabase
    .from('tables')
    .select('*')
    .eq('is_active', true)
    .order('table_number', { ascending: true });

  const tables = (activeTables ?? []) as CafeTable[];
  const requestedNumber = params.meja ? parseInt(params.meja, 10) : NaN;
  const validTable = tables.find((t) => t.table_number === requestedNumber);

  if (!validTable) {
    return <TableFallback tables={tables} requestedMeja={params.meja} />;
  }

  const [{ data: categoriesData }, { data: menuData }] = await Promise.all([
    supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('menu_items')
      .select(`
        id,
        category_id,
        name,
        description,
        price,
        image_url,
        is_available,
        sort_order,
        categories ( id, name ),
        menu_modifier_links (
          sort_order,
          modifier_groups (
            id,
            name,
            is_required,
            max_select,
            sort_order,
            modifier_options (
              id,
              group_id,
              name,
              extra_price,
              sort_order
            )
          )
        )
      `)
      .order('sort_order', { ascending: true }),
  ]);

  return (
    <OrderClient
      table={validTable}
      categories={(categoriesData ?? []) as Category[]}
      initialMenuItems={(menuData ?? []) as unknown as MenuItem[]}
    />
  );
}

export default function OrderPage({ searchParams }: OrderPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
          <p className="text-sm font-medium text-[#78716C]">
            Memuat katalog menu Queen&apos;s Cafe...
          </p>
        </div>
      }
    >
      <OrderContent searchParams={searchParams} />
    </Suspense>
  );
}