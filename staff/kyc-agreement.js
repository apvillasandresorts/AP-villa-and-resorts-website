/**
 * AP Villas · caretaker agreement shown in the staff app (KYC step 3) and in Founder OS.
 * DRAFT for a lawyer to check. The server (docs/founder-os/FoKyc.gs) accepts only this exact text: it keeps the SHA-256 of
 * `StaffAgreement.text()` as FO_KYC.AGREEMENT. Change the text → change `version`, then update that hash
 * (`node tests/founder/backend-kyc.test.mjs` prints the new one when it does not match). Never put personal details here (public repo).
 */
(function () {
  'use strict';
  var A = {
    version: 'v1-2026-12',
    hi: [
      'केयरटेकर समझौता (संस्करण 1, दिसंबर 2026)',
      'यह समझौता AP Villas and Resorts, उज्जैन, मध्य प्रदेश ("मालिक") और उस केयरटेकर ("केयरटेकर") के बीच है, जिनका नाम, मोबाइल नंबर और आधार कार्ड की कॉपी AP Villas स्टाफ़ ऐप में दर्ज है। दोनों भाषाओं का अर्थ एक ही है।',
      '1. काम। केयरटेकर स्टाफ़ ऐप में दिए गए विला की देखभाल करेंगे: सफ़ाई और कमरे तैयार करना, मेहमानों का स्वागत और चेक-इन, मेहमानों की ज़रूरतों का ध्यान, कोई खराबी या नुकसान हो तो बताना, और ऐप में दी गई ट्रेनिंग और घर के नियमों का पालन करना।',
      '2. वेतन। मालिक हर महीने वह वेतन देंगे जो दोनों के बीच तय हुआ है। हर भुगतान स्टाफ़ ऐप में तारीख, रकम और भुगतान के प्रमाण के साथ दर्ज होगा, ताकि केयरटेकर हर भुगतान देख सकें। कोई भी कटौती या एडवांस पहले तय होगा और ऐप में भी दिखेगा।',
      '3. काम के घंटे और छुट्टी। काम के घंटे, साप्ताहिक छुट्टी और अवकाश मालिक के साथ तय किए अनुसार होंगे। छुट्टी लेने से पहले केयरटेकर मालिक को पहले से बताएँगे, आपात स्थिति को छोड़कर।',
      '4. मेहमानों का पैसा। मेहमान से मिला हर रुपया उसी दिन स्टाफ़ ऐप में दर्ज होगा। नकद पैसा मालिक के बताए अनुसार सौंपा या जमा किया जाएगा।',
      '5. मेहमानों की गोपनीयता। मेहमानों के नाम, फ़ोन नंबर, पहचान पत्र और फ़ोटो सिर्फ़ काम के लिए इस्तेमाल होंगे। केयरटेकर इन्हें किसी को नहीं देंगे, इंटरनेट पर नहीं डालेंगे और अपने फ़ोन में कॉपी नहीं रखेंगे।',
      '6. प्रॉपर्टी की देखभाल। केयरटेकर विला और उनके सामान का ध्यान रखेंगे, टूट-फूट या कुछ खोने पर तुरंत बताएँगे, और मालिक की अनुमति के बिना किसी को विला में रुकने या उसका इस्तेमाल करने नहीं देंगे।',
      '7. व्यवहार। केयरटेकर मेहमानों और पड़ोसियों से विनम्रता से बात करेंगे, ड्यूटी पर या प्रॉपर्टी पर शराब, धूम्रपान या नशा नहीं करेंगे, और किसी भी मेहमान के साथ कभी गलत व्यवहार नहीं करेंगे।',
      '8. निजी जानकारी। केयरटेकर अपने आधार कार्ड की कॉपी और आपात स्थिति के लिए परिवार के एक सदस्य का नाम और फ़ोन नंबर देंगे। मालिक इन्हें निजी रखेंगे, सिर्फ़ पहचान की जाँच, आपात स्थिति और कानून की ज़रूरत के लिए इस्तेमाल करेंगे, और किसी और को नहीं देंगे। काम ख़त्म होने के एक साल के अंदर इन्हें मिटा दिया जाएगा, जब तक कानून इन्हें ज़्यादा समय रखने को न कहे।',
      '9. अवधि और समाप्ति। यह समझौता हस्ताक्षर की तारीख से शुरू होगा और तब तक चलेगा जब तक कोई भी पक्ष 15 दिन का नोटिस देकर इसे ख़त्म न करे (या मालिक की ओर से नोटिस की जगह 15 दिन का वेतन)। चोरी, धोखाधड़ी, हिंसा, किसी मेहमान को नुकसान या गंभीर दुर्व्यवहार पर मालिक इसे तुरंत ख़त्म कर सकते हैं। दोनों पक्ष साल में एक बार इस समझौते की समीक्षा करेंगे।',
      '10. काम छोड़ने पर। काम छोड़ते समय केयरटेकर AP Villas की सभी चाबियाँ, नकद, कागज़ और सामान लौटाएँगे, और मालिक आख़िरी काम के दिन तक का पूरा बकाया देंगे।',
      '11. विवाद। कोई भी मतभेद होने पर दोनों पक्ष पहले बात करके सुलझाने की कोशिश करेंगे। ऐसा न हो पाने पर उज्जैन, मध्य प्रदेश की अदालतों का अधिकार क्षेत्र होगा।',
      '12. इलेक्ट्रॉनिक स्वीकृति। केयरटेकर स्टाफ़ ऐप में टिक लगाकर और स्क्रीन पर हस्ताक्षर करके यह समझौता स्वीकार करते हैं। तारीख, समय और हस्ताक्षर समझौते के इसी संस्करण के साथ सहेजे जाते हैं, और इसकी कॉपी ऐप में देखी जा सकती है। दोनों पक्ष चाहें तो छपी हुई कॉपी पर भी हस्ताक्षर कर सकते हैं।',
    ],
    en: [
      'Caretaker agreement (version 1, December 2026)',
      'This agreement is between AP Villas and Resorts, Ujjain, Madhya Pradesh (the "Owner"), and the caretaker whose name, mobile number and Aadhaar card copy are recorded in the AP Villas staff app (the "Caretaker"). Both languages have the same meaning.',
      '1. Work. The Caretaker looks after the villas assigned in the staff app: cleaning and preparing rooms, welcoming and checking in guests, looking after guests\' needs, reporting any fault or damage, and following the training and house rules given in the app.',
      '2. Pay. The Owner pays each month the pay agreed between them. Every payment is recorded in the staff app with the date, amount and proof of payment, so the Caretaker can see each payment. Any deduction or advance is agreed first and also shown in the app.',
      '3. Hours and leave. Working hours, weekly off and leave are as agreed with the Owner. The Caretaker tells the Owner in advance before taking leave, except in an emergency.',
      '4. Guest money. Every rupee received from a guest is recorded in the staff app the same day. Cash is handed over or deposited as the Owner instructs.',
      '5. Guest privacy. Guests\' names, phone numbers, ID documents and photos are used only for work. The Caretaker does not give them to anyone, does not put them on the internet and does not keep copies on a personal phone.',
      '6. Care of the property. The Caretaker takes care of the villas and their contents, reports any breakage or loss at once, and does not let anyone stay in or use the villas without the Owner\'s permission.',
      '7. Conduct. The Caretaker speaks politely with guests and neighbours, does not drink alcohol, smoke or take intoxicants on duty or on the property, and never behaves improperly with any guest.',
      '8. Personal details. The Caretaker gives a copy of the Aadhaar card and, for emergencies, the name and phone number of one family member. The Owner keeps them private, uses them only for identity checks, emergencies and where the law requires, and does not give them to anyone else. They are deleted within one year after the work ends, unless the law requires keeping them longer.',
      '9. Term and ending. This agreement starts on the date it is signed and continues until either side ends it with 15 days\' notice (or, from the Owner, 15 days\' pay instead of notice). The Owner may end it at once for theft, fraud, violence, harm to a guest or serious misconduct. Both sides review this agreement once a year.',
      '10. On leaving. When leaving, the Caretaker returns all keys, cash, papers and belongings of AP Villas, and the Owner pays all dues up to the last working day.',
      '11. Disputes. Both sides first try to settle any disagreement by talking. If that does not work, the courts at Ujjain, Madhya Pradesh, have jurisdiction.',
      '12. Electronic acceptance. The Caretaker accepts this agreement by ticking the box and signing on the screen in the staff app. The date, time and signature are saved with this version of the agreement, and a copy can be seen in the app. Both sides may also sign a printed copy.',
    ],
  };
  /** The exact text the caretaker accepts (Hindi, then English). The server checks its SHA-256. */
  A.text = function () { return A.hi.join('\n\n') + '\n\n----\n\n' + A.en.join('\n\n'); };
  if (typeof window !== 'undefined') window.StaffAgreement = A;
  if (typeof module !== 'undefined') module.exports = A;
})();
