import { Order, SelectedModifierSnapshot } from '@/types/database';

export const CAFE_WA_NUMBER = '6283879078302';
export const CAFE_WA_DISPLAY = '083879078302';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function normalizeIndonesianPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) {
    return '62' + digits.slice(1);
  }
  if (digits.startsWith('8')) {
    return '62' + digits;
  }
  return digits;
}

export function buildWhatsAppOrderUrl(
  order: Order,
  items: {
    name: string;
    quantity: number;
    subtotal: number;
    modifiers: SelectedModifierSnapshot[];
    notes?: string | null;
  }[]
): string {
  const itemLines = items
    .map((item, idx) => {
      const modText =
        item.modifiers.length > 0
          ? `\n   Varian: ${item.modifiers
              .map((m) =>
                m.extra_price > 0
                  ? `${m.option_name} (+${formatRupiah(m.extra_price)})`
                  : m.option_name
              )
              .join(', ')}`
          : '';
      const noteText = item.notes ? `\n   Catatan: ${item.notes}` : '';
      return `${idx + 1}. ${item.name} x${item.quantity} — ${formatRupiah(item.subtotal)}${modText}${noteText}`;
    })
    .join('\n');

  const paymentLabel =
    order.payment_method === 'QRIS' ? 'QRIS' : 'Bayar di Kasir';

  const message = [
    `*PESANAN BARU - QUEEN'S CAFE*`,
    `Kode Order: *${order.order_code}*`,
    `Meja: *Meja ${order.table_number}*`,
    `Pemesan: *${order.customer_name}*`,
    `Metode Bayar: ${paymentLabel} (${order.payment_status === 'PAID' ? 'LUNAS' : 'Menunggu Bayar'})`,
    `--------------------------------`,
    itemLines,
    `--------------------------------`,
    `*TOTAL: ${formatRupiah(order.total_amount)}*`,
    ``,
    `Mohon segera diproses ya kak. Terima kasih!`,
  ].join('\n');

  return `https://wa.me/${CAFE_WA_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildCustomerReceiptText(order: Order): string {
  const items = order.order_items ?? [];
  const itemLines =
    items.length > 0
      ? items
          .map((item, idx) => {
            const mods = item.selected_modifiers ?? [];
            const modText =
              mods.length > 0
                ? `\n   Varian: ${mods
                    .map((m) =>
                      m.extra_price > 0
                        ? `${m.option_name} (+${formatRupiah(m.extra_price)})`
                        : m.option_name
                    )
                    .join(', ')}`
                : '';
            const noteText = item.item_notes ? `\n   Catatan: ${item.item_notes}` : '';
            return `${idx + 1}. ${item.menu_name_snapshot} x${item.quantity} — ${formatRupiah(item.subtotal)}${modText}${noteText}`;
          })
          .join('\n')
      : '- Rincian pesanan tercatat di sistem kasir';

  const paymentLabel =
    order.payment_method === 'QRIS' ? 'QRIS' : 'Tunai / Kasir';

  return [
    `*STRUK PEMBAYARAN - QUEEN'S CAFE*`,
    `Status: *LUNAS*`,
    `Kode Order: *${order.order_code}*`,
    `Meja: *Meja ${order.table_number}*`,
    `Pemesan: *${order.customer_name}*`,
    `Metode Bayar: ${paymentLabel}`,
    `--------------------------------`,
    itemLines,
    `--------------------------------`,
    `*TOTAL BAYAR: ${formatRupiah(order.total_amount)}*`,
    ``,
    `Terima kasih telah berkunjung ke Queen's Cafe!`,
  ].join('\n');
}

export function buildCustomerWhatsAppUrl(order: Order): string | null {
  const phone = normalizeIndonesianPhone(order.customer_wa);
  if (!phone) return null;
  const message = buildCustomerReceiptText(order);
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}