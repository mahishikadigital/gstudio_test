import type { FinderLang } from '../types/qrscan';

export interface FinderCopy {
  verifiedBadge: string;
  privacyLine: string;
  vehicleHeading: string;
  childHeading: string;
  childZeroPiiReassurance: string;
  lostModeBanner: string;
  lostModeSafeNoteLabel: string;
  quietHoursBanner: string;
  graceBanner: string;
  pausedTitle: string;
  pausedBody: string;
  expiredTitle: string;
  expiredBody: string;
  revokedTitle: string;
  revokedBody: string;
  unactivatedTitle: string;
  unactivatedBody: string;
  activateNowCta: string;
  quickMessageTitle: string;
  quickMessageSubtitle: string;
  callOwnerTitle: string;
  callOwnerSubtitle: string;
  childSosCta: string;
  childSosSubtitle: string;
  helplinesTitle: string;
  emergency112: string;
  childline1098: string;
  presetReasons: { id: string; label: string }[];
  optionalNotePlaceholder: string;
  otpStepTitle: string;
  otpStepSubtitle: string;
  otpVerifiedBanner: string;
  otpChangeNumber: string;
  sendAlertCta: string;
  otpPhoneLabel: string;
  otpSendCta: string;
  otpEnterLabel: string;
  otpVerifyCta: string;
  otpVerifyCallCta: string;
  childLocationPlaceholder: string;
  childConfirmSosCta: string;
  alertSentTitle: string;
  alertSentBody: string;
  smsFallbackCountdown: string;
  smsFallbackTriggered: string;
  ownerReplyReceived: string;
  guardianClaimedTitle: string;
  maskedCallConnectedTitle: string;
  maskedCallConnectedBody: string;
  blockedError: string;
  rateLimitError: string;
  sendAnother: string;
  plateEnding: string;
}

export const FINDER_COPY: Record<FinderLang, FinderCopy> = {
  en: {
    verifiedBadge: 'Verified QR Scan Safety Tag',
    privacyLine: 'No login required · Mobile OTP verified · Personal numbers stay masked',
    vehicleHeading: 'Reach Vehicle Owner',
    childHeading: 'Verified Child Safety Tag',
    childZeroPiiReassurance:
      'For this child’s safety, name, photo, and school are never displayed. Stay with the child in a visible public place while guardians are alerted.',
    lostModeBanner: 'Lost Mode Active — Priority Alert Enabled',
    lostModeSafeNoteLabel: 'Parent Safety Note',
    quietHoursBanner: 'Quiet Hours active for owner — urgent messages still escalate via SMS.',
    graceBanner: 'Tag renewal in grace period — emergency alerts remain active.',
    pausedTitle: 'Tag Temporarily Paused',
    pausedBody:
      'The owner has temporarily paused notifications on this tag. If this is a road emergency, please contact local authorities.',
    expiredTitle: 'Tag Subscription Inactive',
    expiredBody:
      'Direct messaging is inactive because this tag’s annual plan has expired. For emergencies, call 112 immediately.',
    revokedTitle: 'Tag Deactivated',
    revokedBody:
      'This QR tag has been permanently deactivated by the owner or safety operations.',
    unactivatedTitle: 'Unactivated Safety Tag',
    unactivatedBody:
      'This sticker is genuine and ready to link to a vehicle or child profile in under 2 minutes.',
    activateNowCta: 'Activate This Tag',
    quickMessageTitle: 'Send Quick Message',
    quickMessageSubtitle: 'Mobile OTP verified · Instant WhatsApp + 60s SMS fallback · No login',
    callOwnerTitle: 'Masked Call to Owner',
    callOwnerSubtitle: 'Mobile OTP verified · Temporary virtual bridge · Both numbers hidden',
    childSosCta: 'I Found a Child — Alert Parents Now',
    childSosSubtitle: 'Mobile OTP verified · Alerts all guardians simultaneously · No login',
    helplinesTitle: 'Immediate Indian Emergency Helplines',
    emergency112: '112 · National Emergency',
    childline1098: '1098 · Childline India',
    presetReasons: [
      { id: 'blocking', label: 'Vehicle is blocking exit' },
      { id: 'headlights', label: 'Headlights or hazard left on' },
      { id: 'towing', label: 'Towing / No-parking zone alert' },
      { id: 'window', label: 'Window open or alarm ringing' },
      { id: 'damage', label: 'Minor bump or urgent issue' },
    ],
    optionalNotePlaceholder: 'Optional short note (e.g., Gate 2 basement pillar B4)',
    otpStepTitle: 'Verify Your Mobile Number (No Account Needed)',
    otpStepSubtitle:
      'A quick 6-digit OTP confirms this request is genuine. Your number is masked and never shown to the owner.',
    otpVerifiedBanner: 'Authentic mobile verified via OTP',
    otpChangeNumber: 'Change',
    sendAlertCta: 'Send Verified Alert',
    otpPhoneLabel: 'Your 10-digit mobile number (kept masked)',
    otpSendCta: 'Send 6-Digit OTP',
    otpEnterLabel: 'Enter 6-digit OTP (check Simulator tray)',
    otpVerifyCta: 'Verify OTP',
    otpVerifyCallCta: 'Connect Masked Call Bridge',
    childLocationPlaceholder: 'Where are you right now? (e.g., Metro Gate 3 security desk)',
    childConfirmSosCta: 'Alert All Verified Guardians Now',
    alertSentTitle: 'Verified Alert Delivered via WhatsApp',
    alertSentBody:
      'Your OTP-verified alert has been delivered without revealing your phone number. Keep this page open to see the owner’s quick reply.',
    smsFallbackCountdown: 'Auto-escalating to SMS fallback if unread in',
    smsFallbackTriggered: '60s SMS fallback triggered automatically to ensure delivery.',
    ownerReplyReceived: 'Owner Quick Reply',
    guardianClaimedTitle: 'Guardian Responding',
    maskedCallConnectedTitle: 'Masked Call Bridge Ready',
    maskedCallConnectedBody:
      'Dial the temporary virtual number below. It expires automatically after this session and hides both personal numbers.',
    blockedError:
      'Unable to send alert: this mobile number has been blocked by the tag owner or safety moderation.',
    rateLimitError:
      'Too many alerts sent recently from this number. Please wait a minute before trying again.',
    sendAnother: 'Back to Tag Options',
    plateEnding: 'Ending',
  },
  hi: {
    verifiedBadge: 'सत्यापित QR Scan सुरक्षा टैग',
    privacyLine: 'लॉगिन आवश्यक नहीं · मोबाइल OTP सत्यापित · निजी नंबर गुप्त रहते हैं',
    vehicleHeading: 'वाहन मालिक से संपर्क करें',
    childHeading: 'सत्यापित बाल सुरक्षा टैग',
    childZeroPiiReassurance:
      'बच्चे की सुरक्षा के लिए नाम, फोटो या स्कूल नहीं दिखाया जाता। कृपया बच्चे के साथ सुरक्षित सार्वजनिक स्थान पर रहें जब तक अभिभावक न पहुँचें।',
    lostModeBanner: 'लॉस्ट मोड सक्रिय — प्राथमिकता अलर्ट चालू है',
    lostModeSafeNoteLabel: 'अभिभावक सुरक्षा नोट',
    quietHoursBanner: 'मालिक का क्वाइट आवर्स सक्रिय है — ज़रूरी संदेश SMS पर जाएंगे।',
    graceBanner: 'टैग नवीनीकरण ग्रेस अवधि में है — आपातकालीन अलर्ट सक्रिय हैं।',
    pausedTitle: 'टैग अस्थायी रूप से रोका गया',
    pausedBody:
      'मालिक ने इस टैग की सूचनाएँ अस्थायी रूप से बंद की हैं। आपातकाल में स्थानीय सहायता लें।',
    expiredTitle: 'टैग प्लान निष्क्रिय',
    expiredBody:
      'वार्षिक प्लान समाप्त होने के कारण सीधा संदेश बंद है। आपातकाल में 112 पर कॉल करें।',
    revokedTitle: 'टैग निष्क्रिय किया गया',
    revokedBody:
      'यह QR टैग मालिक या सुरक्षा टीम द्वारा स्थायी रूप से बंद कर दिया गया है।',
    unactivatedTitle: 'नया असक्रिय सुरक्षा टैग',
    unactivatedBody:
      'यह असली QR Scan टैग है। 2 मिनट से कम समय में वाहन या बच्चे से जोड़ें।',
    activateNowCta: 'टैग सक्रिय करें',
    quickMessageTitle: 'त्वरित संदेश भेजें',
    quickMessageSubtitle: 'मोबाइल OTP सत्यापित · तुरंत WhatsApp + 60s SMS · बिना लॉगिन',
    callOwnerTitle: 'मास्क्ड कॉल करें',
    callOwnerSubtitle: 'मोबाइल OTP सत्यापित · अस्थायी वर्चुअल नंबर · दोनों नंबर गुप्त',
    childSosCta: 'मुझे बच्चा मिला है — अभिभावकों को तुरंत सूचित करें',
    childSosSubtitle: 'मोबाइल OTP सत्यापित · सभी अभिभावकों को एक साथ अलर्ट · बिना लॉगिन',
    helplinesTitle: 'तत्काल भारतीय आपातकालीन हेल्पलाइन',
    emergency112: '112 · राष्ट्रीय आपातकाल',
    childline1098: '1098 · चाइल्डलाइन इंडिया',
    presetReasons: [
      { id: 'blocking', label: 'गाड़ी रास्ता रोक रही है' },
      { id: 'headlights', label: 'हेडलाइट या इंडिकेटर चालू है' },
      { id: 'towing', label: 'टोइंग / नो-पार्किंग चेतावनी' },
      { id: 'window', label: 'शीशा खुला है या अलार्म बज रहा है' },
      { id: 'damage', label: 'मामूली टक्कर या ज़रूरी सूचना' },
    ],
    optionalNotePlaceholder: 'वैकल्पिक छोटा संदेश (जैसे: गेट 2 बेसमेंट पिलर B4)',
    otpStepTitle: 'अपना मोबाइल नंबर सत्यापित करें (लॉगिन नहीं चाहिए)',
    otpStepSubtitle:
      '6-अंकीय OTP सुनिश्चित करता है कि अनुरोध वास्तविक है। आपका नंबर मालिक को नहीं दिखाया जाता।',
    otpVerifiedBanner: 'मोबाइल OTP द्वारा सत्यापित',
    otpChangeNumber: 'बदलें',
    sendAlertCta: 'सत्यापित अलर्ट भेजें',
    otpPhoneLabel: 'आपका 10-अंकीय मोबाइल नंबर (गुप्त रहेगा)',
    otpSendCta: '6-अंकीय OTP भेजें',
    otpEnterLabel: '6-अंकीय OTP दर्ज करें (सिम्युलेटर देखें)',
    otpVerifyCta: 'OTP सत्यापित करें',
    otpVerifyCallCta: 'मास्क्ड कॉल ब्रिज जोड़ें',
    childLocationPlaceholder: 'आप अभी कहाँ हैं? (जैसे: मेट्रो गेट 3 सुरक्षा डेस्क)',
    childConfirmSosCta: 'सभी सत्यापित अभिभावकों को तुरंत अलर्ट करें',
    alertSentTitle: 'मालिक को सत्यापित WhatsApp अलर्ट भेजा गया',
    alertSentBody:
      'आपका OTP-सत्यापित संदेश बिना आपका नंबर दिखाए भेज दिया गया है। मालिक का उत्तर देखने के लिए यह पेज खुला रखें।',
    smsFallbackCountdown: 'उत्तर न मिलने पर SMS अलर्ट स्वतः जाएगा:',
    smsFallbackTriggered: '60 सेकंड बाद ऑटो SMS फ़ॉलबैक सफलतापूर्वक भेजा गया।',
    ownerReplyReceived: 'मालिक का त्वरित उत्तर',
    guardianClaimedTitle: 'अभिभावक संपर्क में हैं',
    maskedCallConnectedTitle: 'मास्क्ड कॉल ब्रिज तैयार है',
    maskedCallConnectedBody:
      'नीचे दिए गए अस्थायी वर्चुअल नंबर पर कॉल करें। दोनों के व्यक्तिगत नंबर पूरी तरह सुरक्षित हैं।',
    blockedError: 'अलर्ट नहीं भेजा जा सकता: यह मोबाइल नंबर सुरक्षा कारणों से ब्लॉक किया गया है।',
    rateLimitError: 'इस नंबर से बहुत अधिक अलर्ट भेजे गए हैं। कृपया एक मिनट बाद प्रयास करें।',
    sendAnother: 'टैग विकल्पों पर वापस जाएँ',
    plateEnding: 'अंतिम अंक',
  },
};
