// Central Merchant UPI Configuration
// Update VITE_MERCHANT_UPI_ID in .env (or swap the fallback below) with your live UPI address.
// Every checkout UPI QR code routes payment directly to this single merchant UPI address.

export const MERCHANT_UPI_ID: string =
  (import.meta.env.VITE_MERCHANT_UPI_ID as string | undefined)?.trim() ||
  'qrscan.payments@okaxis';

export const MERCHANT_PAYEE_NAME = 'QR Scan Safety Tags';

export function buildUpiPaymentUri(params: {
  amountInr: number;
  note: string;
  trRef: string;
  upiId?: string;
}): string {
  const pa = (params.upiId || MERCHANT_UPI_ID).trim();
  const amount = Math.max(0, Math.round(params.amountInr));
  const query = new URLSearchParams({
    pa,
    pn: MERCHANT_PAYEE_NAME,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: params.note.slice(0, 50),
    tr: params.trRef.slice(0, 35),
  });
  return `upi://pay?${query.toString()}`;
}
