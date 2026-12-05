import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Car,
  Baby,
  Users,
  CreditCard,
  Smartphone,
  Landmark,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  LogIn,
} from 'lucide-react';
import {
  purchasePaidTagPack,
  TAG_PACK_CATALOG,
} from '../lib/qrscanService';
import type {
  IssuedPaidTagSummary,
  PaymentMethod,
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
  const [selectedPack, setSelectedPack] = useState<TagPackType>('vehicle_single');
  const [buyerName, setBuyerName] = useState(defaultName);
  const [buyerPhone, setBuyerPhone] = useState(defaultPhone);
  const [deliveryCity, setDeliveryCity] = useState('Bengaluru');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiId, setUpiId] = useState('owner@okhdfcbank');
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

  const pack = TAG_PACK_CATALOG[selectedPack];

  const handlePaySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!buyerName.trim()) {
      setError('Enter your name for the order receipt.');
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

    setProcessing(true);
    try {
      // Realistic simulated gateway settlement step
      await new Promise((r) => window.setTimeout(r, 700));
      const paymentRef = `PAY-${Math.floor(100000 + Math.random() * 900000)}`;

      if (!uid) {
        // Public user paid -> prompt Google Sign-In to bind & issue their paid QR tag(s)
        const pending: PendingPublicPurchase = {
          packType: selectedPack,
          buyerName: buyerName.trim(),
          buyerPhone: buyerPhone.trim(),
          deliveryCity: deliveryCity.trim(),
          paymentMethod,
          paymentRef,
          amountInr: pack.priceInr,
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
        paymentMethod,
        paymentRef,
      });
      setCompletedOrder(result);
      await onOrderCompleted(result.issuedTags, result.orderId);
    } catch {
      setError('Payment could not be completed. Please retry.');
    } finally {
      setProcessing(false);
    }
  };

  // Post-payment receipt for public unauthenticated visitor
  if (pendingPublicReceipt && !uid) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Payment Confirmed · ₹{pendingPublicReceipt.amountInr}
            </h2>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              Ref {pendingPublicReceipt.paymentRef} · {TAG_PACK_CATALOG[pendingPublicReceipt.packType].name} · {pendingPublicReceipt.deliveryCity}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-1.5 text-xs text-teal-950">
          <div className="font-semibold">Final Step: Claim & Activate Your Paid QR Tag</div>
          <p className="text-teal-900/90 leading-relaxed">
            Sign in once with Google so your non-sequential QR tag and 6-digit activation PIN are issued straight into your Family Account for activation.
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

  // Post-payment receipt for signed-in Owner (Tag issued as unactivated -> activate next!)
  if (completedOrder) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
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
          <h2 className="font-display text-lg font-bold text-slate-900">
            {mode === 'owner' ? 'Buy an Additional QR Safety Tag' : 'Order Your Privacy-First QR Safety Tag'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {mode === 'owner'
              ? 'Each new personal vehicle or child tag requires an annual safety plan payment before activation.'
              : 'Select a pack below, complete payment, and immediately receive your QR code & 6-digit activation PIN.'}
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

      {/* Right 5 Cols: Payment & Order Summary */}
      <form
        onSubmit={handlePaySubmit}
        className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
      >
        <div className="pb-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-slate-900">Checkout & Payment</h3>
          <span className="font-mono text-sm font-bold text-teal-800 tabular-nums">
            ₹{pack.priceInr}
          </span>
        </div>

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

          <div className="space-y-2 pt-1">
            <label className="block text-xs font-medium text-slate-700">
              Payment Method (Simulated Gateway)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'upi', label: 'UPI', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'netbanking', label: 'Bank', icon: Landmark },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`h-10 px-2 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      paymentMethod === m.id
                        ? 'border-teal-700 bg-teal-50 text-teal-950'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'upi' && (
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="yourname@okaxis"
                className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            )}
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>{pack.name} (12 months)</span>
            <span className="font-mono tabular-nums">₹{pack.priceInr}</span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Physical sticker delivery + instant digital QR</span>
            <span className="font-mono text-emerald-700">Included</span>
          </div>
          <div className="flex justify-between font-semibold text-slate-900 pt-1.5 border-t border-slate-200">
            <span>Total Payable</span>
            <span className="font-mono tabular-nums">₹{pack.priceInr}</span>
          </div>
        </div>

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
          {processing ? 'Processing Payment…' : `Pay ₹${pack.priceInr} & Issue QR Tag`}
        </button>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>Tag unlocks for activation immediately after payment confirmation.</span>
        </div>
      </form>
    </div>
  );
}
