import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Order } from '@/types/database';
import {
  buildCustomerReceiptText,
  buildCustomerWhatsAppUrl,
  normalizeIndonesianPhone,
} from '@/utils/format';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId: string | undefined = body.orderId;

    if (!orderId) {
      return NextResponse.json(
        { sent: false, reason: 'orderId wajib dikirim' },
        { status: 400 }
      );
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data, error } = await supabase
      .from('orders')
      .select('*, order_items (*)')
      .eq('id', orderId)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { sent: false, reason: 'Pesanan tidak ditemukan' },
        { status: 404 }
      );
    }

    const order = data as unknown as Order;

    // Jika nomor WA tidak diisi pelanggan, lewati tanpa error
    const targetPhone = normalizeIndonesianPhone(order.customer_wa);
    if (!targetPhone) {
      return NextResponse.json({
        sent: false,
        skipped: true,
        reason: 'Nomor WhatsApp pelanggan tidak diisi',
      });
    }

    // Pastikan hanya mengirim struk jika status sudah LUNAS
    if (order.payment_status !== 'PAID') {
      return NextResponse.json({
        sent: false,
        skipped: true,
        reason: 'Pesanan belum lunas',
      });
    }

    const waToken = process.env.WA_GATEWAY_TOKEN;
    const waGatewayUrl =
      process.env.WA_GATEWAY_URL || 'https://api.fonnte.com/send';

    // Jika WA Gateway belum dikonfigurasi, kembalikan URL wa.me untuk fallback manual
    if (!waToken) {
      return NextResponse.json({
        sent: false,
        mode: 'manual',
        waUrl: buildCustomerWhatsAppUrl(order),
      });
    }

    const receiptText = buildCustomerReceiptText(order);

    const gatewayRes = await fetch(waGatewayUrl, {
      method: 'POST',
      headers: {
        Authorization: waToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        target: targetPhone,
        message: receiptText,
        countryCode: '62',
      }),
    });

    const gatewayResult = await gatewayRes.json().catch(() => ({}));

    if (!gatewayRes.ok) {
      return NextResponse.json(
        {
          sent: false,
          mode: 'gateway_error',
          detail: gatewayResult,
          waUrl: buildCustomerWhatsAppUrl(order),
        },
        { status: 200 }
      );
    }

    return NextResponse.json({
      sent: true,
      mode: 'gateway',
      target: targetPhone,
    });
  } catch (err) {
    return NextResponse.json(
      {
        sent: false,
        error: err instanceof Error ? err.message : 'Gagal memproses struk WA',
      },
      { status: 500 }
    );
  }
}