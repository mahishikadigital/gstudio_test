import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Car,
  Baby,
  Users,
  Smartphone,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  LogIn,
  Copy,
  Check,
  ExternalLink,
  FlaskConical,
} from 'lucide-react';
import {
  purchasePaidTagPack,
  TAG_PACK_CATALOG,
} from '../lib/qrscanService';
import {
  buildUpiPaymentUri,
  MERCHANT_PAYEE_NAME,
  MERCHANT_UPI_ID,
} from '../lib/paymentConfig';
import type {
  IssuedPaidTagSummary,
  PendingPublicPurchase,
  TagPackType,
} from '../types/qrscan';

interface Props {
  uid: string | null;
  defaultName?: string;
  defaultPhone?: string;
  mode: 'public' | 'owner';
  onRequireSignInWithPending?: (pending: PendingPublicPurchase) => void;
  onOrderCompleted: (issued: IssuedPaidTagSummary[], orderId: string) => Promise<void>;
  onActivateIssuedTag: (token: string, pin: string) => void;
}

export function BuyTagCheckout({
  uid,
  defaultName = '',
  defaultPhone = '+91 98450 22190',
  mode,
  onRequireSignInWithPending,
  onOrderCompleted,
  onActivateIssuedTag,
}: Props) {
  const [searchParams] = useSearchParams();
  const [selectedPack, setSelectedPack] = useState<TagPackType>('vehicle_single');
  const [buyerName, setBuyerName] = useState(defaultName);
  const [buyerPhone, setBuyerPhone] = useState(defaultPhone);
  const [deliveryCity, setDeliveryCity] = useState('Bengaluru');

  // Temporary MVP Test Mode tick mark (allows manually entering ₹0 or ₹1 for live testing)
  const [testModeEnabled, setTestModeEnabled] = useState(false);
  const [testAmountInput, setTestAmountInput] = useState<'0' | '1'>('1');

  // Merchant UPI confirmation reference (UTR / Transaction ID)
  const [utrInput, setUtrInput] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [sessionTxRef] = useState(() => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return `QRS${100000 + (buf[0] % 900000)}`;
  });

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  // Completed order state (signed-in immediate issuance)
  const [completedOrder, setCompletedOrder] = useState<{
    orderId: string;
    paymentRef: string;
    amountInr: number;
    issuedTags: IssuedPaidTagSummary[];
  } | null>(null);

  // Public unauthenticated payment receipt awaiting sign-in to bind ownership & activate
  const [pendingPublicReceipt, setPendingPublicReceipt] = useState<PendingPublicPurchase | null>(
    null,
  );

  // Respect ?pack=vehicle_single|child_single|family_combo deep links from the landing page
  useEffect(() => {
    const paramPack = searchParams.get('pack');
    if (
      paramPack === 'vehicle_single' ||
      paramPack === 'child_single' ||
      paramPack === 'family_combo'
    ) {
      setSelectedPack(paramPack);
    }
  }, [searchParams]);

  const pack = TAG_PACK_CATALOG[selectedPack];
  const payableAmountInr = testModeEnabled ? Number(testAmountInput) : pack.priceInr;

  const upiUri = useMemo(
    () =>
      buildUpiPaymentUri({
        amountInr: payableAmountInr,
        note: `QR Scan ${pack.name}`,
        trRef: sessionTxRef,
      }),
    [payableAmountInr, pack.name, sessionTxRef],
  );

  const handleCopyUpi = () => {
    navigator.clipboard?.writeText(MERCHANT_UPI_ID);
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!buyerName.trim()) {
      setError('Enter your full name for the order receipt.');
      return;
    }
    const digits = buyerPhone.replace(/\D/g, '');
    if (digits.length < 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!deliveryCity.trim()) {
      setError('Enter your delivery city.');
      return;
    }

    const cleanUtr = utrInput.trim().replace(/[^a-zA-Z0-9\-_]/g, '').slice(0, 32);
    const paymentRef =
      payableAmountInr === 0
        ? `TEST-0-${sessionTxRef}`
        : cleanUtr
          ? `UPI-${cleanUtr}`
          : testModeEnabled
            ? `TEST-1-${sessionTxRef}`
            : `UPI-${sessionTxRef}`;

    setProcessing(true);
    try {
      await new Promise((r) => window.setTimeout(r, 450));

      if (!uid) {
        const pending: PendingPublicPurchase = {
          packType: selectedPack,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          deliveryCity: deliveryCity.trim(),
          paymentMethod: 'upi',
          paymentRef,
          amountInr: payableAmountInr,
        };
        setPendingPublicReceipt(pending);
        return;
      }

      const result = await purchasePaidTagPack({
        uid,
        buyerName: buyerName.trim(),
        buyerPhoneRaw: buyerPhone.trim(),
        deliveryCity: deliveryCity.trim(),
        packType: selectedPack,
        paymentMethod: 'upi',
        paymentRef,
        amountOverrideInr: payableAmountInr,
      });
      setCompletedOrder(result);
      await onOrderCompleted(result.issuedTags, result.orderId);
    } catch {
      setError('Payment confirmation could not be recorded. Please retry.');
    } finally {
      setProcessing(false);
    }
  };

  // Post-payment receipt for public unauthenticated visitor
  if (pendingPublicReceipt && !uid) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Payment Recorded · ₹{pendingPublicReceipt.amountInr}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Ref {pendingPublicReceipt.paymentRef} · {TAG_PACK_CATALOG[pendingPublicReceipt.packType].name} · {pendingPublicReceipt.deliveryCity}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1.5 text-xs text-teal-950">
          <div className="font-semibold">Final Step: Claim & Activate Your Paid QR Tag</div>
          <p className="text-teal-900/90 leading-relaxed">
            Sign in once with Google so your non-sequential QR tag and 6-digit activation PIN are issued straight into your Family Account for immediate activation.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRequireSignInWithPending?.(pendingPublicReceipt)}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors"
        >
          <LogIn className="w-4 h-4" />
          Sign In with Google to Issue & Activate Tag
        </button>
      </div>
    );
  }

  // Post-payment receipt for signed-in Owner
  if (completedOrder) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Payment Successful — Ready to Activate
              </h2>
              <p className="text-xs text-slate-500 font-mono tabular-nums mt-1">
                Order {completedOrder.orderId} · Ref {completedOrder.paymentRef} · Paid ₹{completedOrder.amountInr}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCompletedOrder(null)}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
          >
            Buy Another Pack
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          Your QR safety {completedOrder.issuedTags.length > 1 ? 'tags have' : 'tag has'} been issued in{' '}
          <strong>Unactivated</strong> status. Complete the 2-minute activation step below to bind each tag to a vehicle or child profile.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {completedOrder.issuedTags.map((tag) => (
            <div
              key={tag.publicToken}
              className="p-5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row items-center gap-5"
            >
              <div className="p-2 bg-white border border-slate-200 rounded-lg shrink-0">
                <QRCodeSVG
                  value={`${window.location.origin}/t/${tag.publicToken}`}
                  size={96}
                  level="M"
                />
              </div>
              <div className="flex-1 space-y-2 text-center sm:text-left">
                <div className="font-mono text-sm font-bold text-slate-900">{tag.tagCode}</div>
                <div className="text-xs text-slate-600 capitalize">
                  {tag.category} Safety Tag · Unactivated
                </div>
                <div className="font-mono text-xs text-teal-800">
                  Activation PIN: <strong>{tag.activationPin}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => onActivateIssuedTag(tag.publicToken, tag.activationPin)}
                  className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  Activate Tag Now
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Pack Selector */}
      <div className="lg:col-span-7 space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {mode === 'owner'
              ? 'Buy an Additional QR Safety Tag'
              : 'Order Your Privacy-First QR Safety Tag'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {mode === 'owner'
              ? 'Every new personal vehicle or child tag requires payment via UPI before unlocking activation.'
              : 'Select a pack below, scan the single merchant UPI QR code to pay, and unlock instant tag activation.'}
          </p>
        </div>

        <div className="space-y-3">
          {(Object.keys(TAG_PACK_CATALOG) as TagPackType[]).map((packId) => {
            const item = TAG_PACK_CATALOG[packId];
            const active = selectedPack === packId;
            return (
              <button
                key={packId}
                type="button"
                onClick={() => setSelectedPack(packId)}
                className={`w-full p-5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-teal-700 bg-teal-50/40'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 text-teal-700 shrink-0">
                      {packId === 'vehicle_single' && <Car className="w-5 h-5" />}
                      {packId === 'child_single' && <Baby className="w-5 h-5" />}
                      {packId === 'family_combo' && <Users className="w-5 h-5" />}
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold text-slate-900">
                        {item.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.summary}</div>
                      <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                        {item.highlights.map((h) => (
                          <li key={h}>· {h}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-display text-lg font-bold text-slate-900 tabular-nums">
                      ₹{item.priceInr}
                    </div>
                    <div className="text-[11px] text-slate-500">per year</div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right 5 Cols: Live Single-Merchant UPI QR Payment + Temporary Test Mode Tick */}
      <form
        onSubmit={handlePaySubmit}
        className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
      >
        <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">UPI Checkout</h3>
            <p className="text-[11px] text-slate-500">{MERCHANT_PAYEE_NAME}</p>
          </div>
          <div className="text-right">
            <span className="font-mono text-lg font-bold text-teal-800 tabular-nums">
              ₹{payableAmountInr}
            </span>
            {testModeEnabled && (
              <div className="text-[10px] font-mono text-amber-700">
                Test override (std ₹{pack.priceInr})
              </div>
            )}
          </div>
        </div>

        {/* Buyer Contact Details */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              placeholder="e.g., Ananya Rao"
              className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="+91 98450 22190"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Delivery City</label>
              <input
                type="text"
                required
                maxLength={60}
                value={deliveryCity}
                onChange={(e) => setDeliveryCity(e.target.value)}
                placeholder="Bengaluru"
                className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        </div>

        {/* TEMPORARY MVP TEST MODE TICK MARK (Remove once live testing is finished) */}
        <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={testModeEnabled}
              onChange={(e) => setTestModeEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-amber-400 text-teal-700 focus:ring-teal-600"
            />
            <span className="text-xs text-amber-950 leading-snug">
              <span className="font-semibold inline-flex items-center gap-1">
                <FlaskConical className="w-3.5 h-3.5 text-amber-700" />
                MVP Test Mode (Temporary)
              </span>
              <span className="block text-[11px] text-amber-900/80 mt-0.5">
                Tick to manually set payable amount to ₹0 or ₹1 for live payment testing.
              </span>
            </span>
          </label>

          {testModeEnabled && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-medium text-amber-950">Test Amount (INR):</span>
              <div className="flex items-center gap-1.5">
                {(['0', '1'] as const).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTestAmountInput(amt)}
                    className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                      testAmountInput === amt
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
                <input
                  type="number"
                  min={0}
                  max={1}
                  step={1}
                  value={testAmountInput}
                  onChange={(e) => {
                    const v = e.target.value === '0' ? '0' : '1';
                    setTestAmountInput(v);
                  }}
                  aria-label="Manual test amount 0 or 1"
                  className="w-16 h-8 px-2 text-xs font-mono text-center bg-white border border-amber-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          )}
        </div>

        {/* Live Merchant UPI QR Code Block (Hidden only when Test Amount is ₹0) */}
        {payableAmountInr > 0 ? (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-teal-700" />
                Scan UPI QR to Pay ₹{payableAmountInr}
              </span>
              <span className="text-[11px] text-slate-500">GPay · PhonePe · Paytm</span>
            </div>

            <div className="flex flex-col items-center gap-2.5 py-2">
              <div className="p-3 bg-white border border-slate-200 rounded-xl">
                <QRCodeSVG value={upiUri} size={164} level="M" />
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-mono font-semibold text-slate-800">{MERCHANT_UPI_ID}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:text-teal-900"
                >
                  {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedUpi ? 'Copied' : 'Copy UPI'}
                </button>
              </div>

              <a
                href={upiUri}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2"
              >
                Open Directly in UPI App
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                UPI Transaction / UTR Reference (Optional for instant test verification)
              </label>
              <input
                type="text"
                maxLength={32}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g., 432198765432"
                className="w-full h-9 px-3 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
            <strong>₹0 Test Order Active:</strong> Skip UPI transfer and click below to immediately test tag issuance and activation.
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={processing}
          className="w-full min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl transition-colors"
        >
          {processing
            ? 'Issuing Your QR Tag…'
            : payableAmountInr === 0
              ? 'Complete ₹0 Test Order & Issue QR Tag'
              : `Confirm ₹${payableAmountInr} UPI Payment & Issue Tag`}
        </button>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>Payments route directly to the single merchant UPI QR above.</span>
        </div>
      </form>
    </div>
  );
}
