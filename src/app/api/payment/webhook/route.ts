import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('x-webhook-secret');
    const expectedSecret = process.env.PAYMENT_WEBHOOK_SECRET;

    if (expectedSecret && authHeader !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized webhook' }, { status: 401 });
    }

    const body = await req.json();
    const orderCode: string | undefined = body.order_id || body.external_id;
    const rawStatus: string = (
      body.transaction_status ||
      body.status ||
      ''
    ).toUpperCase();

    if (!orderCode) {
      return NextResponse.json(
        { error: 'order_id / external_id tidak ditemukan' },
        { status: 400 }
      );
    }

    const isSettled = ['SETTLEMENT', 'CAPTURE', 'PAID', 'SUCCEEDED'].includes(
      rawStatus
    );

    if (!isSettled) {
      return NextResponse.json({
        received: true,
        message: `Status ${rawStatus} diabaikan`,
      });
    }

    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data, error } = await supabaseAdmin
      .from('orders')
      .update({ payment_status: 'PAID' })
      .eq('order_code', orderCode)
      .select('id, order_code, payment_status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      order: data,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid payload' },
      { status: 400 }
    );
  }
}