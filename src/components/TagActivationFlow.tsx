import { useState } from 'react';
import { ShieldCheck, Car, Baby, KeyRound, ArrowRight, CheckCircle2 } from 'lucide-react';
import type { PublicTag, TagCategory } from '../types/qrscan';
import { activateUnclaimedTag, fetchPublicTagByToken } from '../lib/qrscanService';

interface Props {
  uid: string | null;
  initialTag?: PublicTag | null;
  initialToken?: string;
  initialPin?: string;
  defaultPhone?: string;
  onRequireSignIn: () => void;
  onActivated: (publicToken: string) => void;
  onCancel?: () => void;
}

export function TagActivationFlow({
  uid,
  initialTag,
  initialToken = '',
  initialPin = '',
  defaultPhone = '+91 98450 22190',
  onRequireSignIn,
  onActivated,
  onCancel,
}: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(initialTag ? 2 : 1);
  const [tokenInput, setTokenInput] = useState(initialTag?.publicToken || initialToken);
  const [resolvedTag, setResolvedTag] = useState<PublicTag | null>(initialTag || null);
  const [activationPin, setActivationPin] = useState(initialPin);
  const [category, setCategory] = useState<TagCategory>(initialTag?.category || 'vehicle');
  const [privateLabel, setPrivateLabel] = useState('');
  const [displayTitle, setDisplayTitle] = useState('');
  const [fullPlateNumber, setFullPlateNumber] = useState('');
  const [showPlateLast4, setShowPlateLast4] = useState(true);
  const [ownerPhone, setOwnerPhone] = useState(defaultPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLookupToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!tokenInput.trim()) {
      setError('Enter the QR token printed under the code.');
      return;
    }
    setLoading(true);
    try {
      const found = await fetchPublicTagByToken(tokenInput.trim());
      if (!found) {
        setError('No QR tag found for that token. Check the code on your pack.');
      } else if (found.status !== 'unactivated') {
        setError(`Tag ${found.tagCode} is already ${found.status.replace('_', ' ')}.`);
      } else {
        setResolvedTag(found);
        setCategory(found.category);
        setStep(2);
      }
    } catch {
      setError('Could not verify tag token. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!uid) {
      onRequireSignIn();
      return;
    }
    if (!resolvedTag) {
      setError('Missing tag reference.');
      return;
    }
    if (activationPin.trim().length < 6) {
      setError('Enter the 6-digit scratch activation PIN from the sticker pack.');
      return;
    }
    if (!privateLabel.trim()) {
      setError('Enter a private label so you recognise this tag in your dashboard.');
      return;
    }
    setLoading(true);
    try {
      await activateUnclaimedTag({
        uid,
        publicToken: resolvedTag.publicToken,
        activationPin: activationPin.trim(),
        orgId: resolvedTag.orgId,
        category: resolvedTag.category,
        privateLabel: privateLabel.trim(),
        displayTitle:
          resolvedTag.category === 'child'
            ? 'Verified Child Safety Tag'
            : displayTitle.trim() || privateLabel.trim(),
        fullPlateNumber: fullPlateNumber.trim(),
        showPlateLast4,
        ownerPhone: ownerPhone.trim(),
      });
      setStep(3);
      onActivated(resolvedTag.publicToken);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'INVALID_PIN_OR_ALREADY_CLAIMED') {
        setError(
          'Activation rejected: the 6-digit scratch PIN did not match or this tag was already claimed.',
        );
      } else {
        setError('Unable to activate this tag right now. Please check your PIN and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!uid) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <KeyRound className="w-5 h-5 text-teal-700 shrink-0" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Sign in to link this safety tag
            </h3>
            <p className="text-xs text-slate-500">
              Finders never need an account, but owners sign in once to bind tags to their Family Account.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRequireSignIn}
          className="w-full min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
        >
          Continue with Google Sign-In
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Activate Physical QR Tag
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Step {step} of 3 · {step === 1 ? 'Verify QR Token' : step === 2 ? 'Scratch PIN & Privacy Profile' : 'Tag Live'}
          </p>
        </div>
        {onCancel && step !== 3 && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap"
          >
            Cancel
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
          {error}
        </div>
      )}

      {step === 1 && (
        <form onSubmit={handleLookupToken} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              QR Public Token (from sticker back or batch sheet)
            </label>
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="e.g., qrX9k2Lm8pQ4"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {loading ? 'Verifying Tag…' : 'Verify Tag Token'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}

      {step === 2 && resolvedTag && (
        <form onSubmit={handleActivateSubmit} className="space-y-4">
          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              {category === 'child' ? (
                <Baby className="w-4 h-4 text-teal-700 shrink-0" />
              ) : (
                <Car className="w-4 h-4 text-teal-700 shrink-0" />
              )}
              <div>
                <span className="font-mono font-semibold text-slate-900">{resolvedTag.tagCode}</span>
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="text-slate-600 capitalize">{resolvedTag.category} Safety Tag</span>
              </div>
            </div>
            <span className="font-mono text-[11px] text-slate-500">{resolvedTag.publicToken}</span>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              6-Digit Scratch Activation PIN
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={8}
              value={activationPin}
              onChange={(e) => setActivationPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 6-digit PIN from sticker pack"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
            <p className="text-[11px] text-slate-500">
              Verified server-side by Firestore rules so bystanders cannot hijack unactivated stickers.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Private Label (visible only to you in Dashboard)
            </label>
            <input
              type="text"
              maxLength={80}
              value={privateLabel}
              onChange={(e) => setPrivateLabel(e.target.value)}
              placeholder={
                resolvedTag.category === 'child'
                  ? 'e.g., Ananya — School Bag Tag'
                  : 'e.g., White Hyundai Creta'
              }
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          {resolvedTag.category === 'vehicle' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Public Safe Vehicle Description
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={displayTitle}
                    onChange={(e) => setDisplayTitle(e.target.value)}
                    placeholder="e.g., White SUV"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Registration Number (private)
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={fullPlateNumber}
                    onChange={(e) => setFullPlateNumber(e.target.value.toUpperCase())}
                    placeholder="KA 05 AB 1234"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPlateLast4}
                  onChange={(e) => setShowPlateLast4(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Show only last 4 registration digits to finders (never full plate)
              </label>
            </>
          ) : (
            <div className="p-3.5 rounded-lg bg-teal-50/70 border border-teal-200 text-xs text-teal-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                Child Zero-PII Protection Locked On
              </div>
              <p className="text-teal-800/90 leading-relaxed">
                Public scan screens will strictly display “Verified Child Safety Tag” with zero name, photo, or school information.
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Primary WhatsApp / SMS Alert Number (never shown to finders)
            </label>
            <input
              type="tel"
              maxLength={24}
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
          >
            {loading ? 'Activating Tag…' : 'Verify PIN & Activate Tag'}
          </button>
        </form>
      )}

      {step === 3 && resolvedTag && (
        <div className="py-4 text-center space-y-3">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
          <h4 className="font-display text-base font-semibold text-slate-900">
            Tag {resolvedTag.tagCode} is now active
          </h4>
          <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
            Anyone scanning this sticker can now reach you privately without seeing your phone number.
          </p>
        </div>
      )}
    </div>
  );
}
