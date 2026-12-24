// HINDI-NAMES:START (same code in docs/founder-os/FoStaff.gs; tests/founder/backend-staff.test.mjs checks they match)
/**
 * Writes names in Devanagari for the Hindi staff screens and emails: villas, suites, booking sources, guests and staff.
 * Known words come from a list (villa names, booking sites, common Indian first names and surnames); any other Latin word is
 * spelt by sound (Sharma → शर्मा, Mahesh → महेश). Digits, symbols and words already in Devanagari stay as they are.
 * Spelling by sound is a best guess; the original English name is kept in the data and shown in English mode.
 */
var AP_HINDI_WORDS = {
  // villas, suites and the brand
  divinestay: 'डिवाइनस्टे', ap: 'एपी', suite: 'सूट', suites: 'सूट्स', om: 'ओम', shanti: 'शांति', stay: 'स्टे', villa: 'विला', villas: 'विलाज़', aranya: 'अरण्य',
  rudrangan: 'रुद्रांगन', classic: 'क्लासिक', deluxe: 'डीलक्स', supreme: 'सुप्रीम', resorts: 'रिज़ॉर्ट्स', resort: 'रिज़ॉर्ट', and: 'एंड', ujjain: 'उज्जैन', mahakal: 'महाकाल',
  // booking sources
  direct: 'सीधी', whatsapp: 'व्हाट्सऐप', phone: 'फ़ोन', website: 'वेबसाइट', airbnb: 'एयरबीएनबी', 'booking.com': 'बुकिंग.कॉम', booking: 'बुकिंग', makemytrip: 'मेकमायट्रिप',
  goibibo: 'गोआईबीबो', agoda: 'अगोडा', expedia: 'एक्सपीडिया', instagram: 'इंस्टाग्राम', google: 'गूगल', referral: 'रेफ़रल', walk: 'वॉक', 'in': 'इन', repeat: 'रिपीट', guest: 'गेस्ट',
  email: 'ईमेल', call: 'कॉल', agent: 'एजेंट', travel: 'ट्रैवल', ota: 'ओटीए', other: 'अन्य', sample: 'सैंपल', demo: 'डेमो', team: 'टीम', family: 'फ़ैमिली', group: 'ग्रुप',
  // titles
  mr: 'श्री', mrs: 'श्रीमती', ms: 'सुश्री', miss: 'सुश्री', dr: 'डॉ.', shri: 'श्री', smt: 'श्रीमती', ji: 'जी',
  // surnames
  sharma: 'शर्मा', verma: 'वर्मा', varma: 'वर्मा', gupta: 'गुप्ता', singh: 'सिंह', kumar: 'कुमार', kumari: 'कुमारी', patel: 'पटेल', khan: 'ख़ान', iyer: 'अय्यर', rao: 'राव',
  agarwal: 'अग्रवाल', aggarwal: 'अग्रवाल', agrawal: 'अग्रवाल', jain: 'जैन', mishra: 'मिश्रा', tiwari: 'तिवारी', pandey: 'पांडे', yadav: 'यादव', joshi: 'जोशी', mehta: 'मेहता',
  shah: 'शाह', reddy: 'रेड्डी', nair: 'नायर', chauhan: 'चौहान', thakur: 'ठाकुर', chaudhary: 'चौधरी', choudhary: 'चौधरी', dubey: 'दुबे', dwivedi: 'द्विवेदी', trivedi: 'त्रिवेदी',
  chaturvedi: 'चतुर्वेदी', srivastava: 'श्रीवास्तव', shrivastava: 'श्रीवास्तव', saxena: 'सक्सेना', kapoor: 'कपूर', malhotra: 'मल्होत्रा', khanna: 'खन्ना', bansal: 'बंसल', goel: 'गोयल',
  goyal: 'गोयल', mittal: 'मित्तल', garg: 'गर्ग', rathore: 'राठौर', rajput: 'राजपूत', sinha: 'सिन्हा', prasad: 'प्रसाद', das: 'दास', roy: 'रॉय', banerjee: 'बनर्जी', chatterjee: 'चटर्जी',
  mukherjee: 'मुखर्जी', ghosh: 'घोष', bose: 'बोस', sen: 'सेन', naidu: 'नायडू', pillai: 'पिल्लई', menon: 'मेनन', kulkarni: 'कुलकर्णी', deshpande: 'देशपांडे', patil: 'पाटिल',
  jadhav: 'जाधव', pawar: 'पवार', shinde: 'शिंदे', sawant: 'सावंत', desai: 'देसाई', bhatt: 'भट्ट', bhat: 'भट', vyas: 'व्यास', soni: 'सोनी', sahu: 'साहू', nayak: 'नायक',
  tripathi: 'त्रिपाठी', shukla: 'शुक्ला', upadhyay: 'उपाध्याय', dixit: 'दीक्षित', awasthi: 'अवस्थी', bajpai: 'बाजपेयी', rastogi: 'रस्तोगी', arora: 'अरोड़ा', bhatia: 'भाटिया',
  sethi: 'सेठी', chopra: 'चोपड़ा', grover: 'ग्रोवर', ahuja: 'आहूजा', kohli: 'कोहली', gill: 'गिल', sandhu: 'संधू', dhillon: 'ढिल्लों', rana: 'राणा', negi: 'नेगी', rawat: 'रावत',
  bisht: 'बिष्ट', parmar: 'परमार', solanki: 'सोलंकी', jadeja: 'जडेजा', modi: 'मोदी', gandhi: 'गांधी', kaur: 'कौर', ali: 'अली', ahmed: 'अहमद', ahmad: 'अहमद', hussain: 'हुसैन',
  qureshi: 'क़ुरैशी', sheikh: 'शेख़', ansari: 'अंसारी', siddiqui: 'सिद्दीक़ी', fernandes: 'फ़र्नांडिस', dsouza: 'डिसूज़ा', thomas: 'थॉमस', george: 'जॉर्ज', joseph: 'जोसेफ़',
  mathew: 'मैथ्यू', john: 'जॉन', paul: 'पॉल', kaushik: 'कौशिक', bhardwaj: 'भारद्वाज', vashisht: 'वशिष्ठ', purohit: 'पुरोहित', vaishnav: 'वैष्णव', sharan: 'शरण', lal: 'लाल',
  nath: 'नाथ', chand: 'चंद', dev: 'देव', bhai: 'भाई', ben: 'बेन', devi: 'देवी', raj: 'राज',
  // first names
  mahesh: 'महेश', ramesh: 'रमेश', suresh: 'सुरेश', rajesh: 'राजेश', dinesh: 'दिनेश', ganesh: 'गणेश', naresh: 'नरेश', mukesh: 'मुकेश', rakesh: 'राकेश', umesh: 'उमेश',
  hitesh: 'हितेश', paresh: 'परेश', jignesh: 'जिग्नेश', amit: 'अमित', sumit: 'सुमित', rahul: 'राहुल', rohit: 'रोहित', mohit: 'मोहित', ankit: 'अंकित', ankur: 'अंकुर',
  vivek: 'विवेक', vikas: 'विकास', vijay: 'विजय', ajay: 'अजय', sanjay: 'संजय', manoj: 'मनोज', anil: 'अनिल', sunil: 'सुनील', ravi: 'रवि', hari: 'हरि', mani: 'मणि', ram: 'राम', shyam: 'श्याम',
  krishna: 'कृष्णा', gopal: 'गोपाल', arun: 'अरुण', varun: 'वरुण', karan: 'करण', arjun: 'अर्जुन', aditya: 'आदित्य', abhishek: 'अभिषेक', akash: 'आकाश', aman: 'अमन',
  anand: 'आनंद', ashok: 'अशोक', deepak: 'दीपक', gaurav: 'गौरव', harsh: 'हर्ष', manish: 'मनीष', nitin: 'नितिन', pankaj: 'पंकज', pradeep: 'प्रदीप', prakash: 'प्रकाश',
  rajat: 'रजत', sachin: 'सचिन', saurabh: 'सौरभ', shubham: 'शुभम', siddharth: 'सिद्धार्थ', vishal: 'विशाल', yash: 'यश', apoorv: 'अपूर्व', apurv: 'अपूर्व', ayush: 'आयुष',
  aryan: 'आर्यन', kunal: 'कुणाल', nikhil: 'निखिल', prateek: 'प्रतीक', pratik: 'प्रतीक', rishabh: 'ऋषभ', tarun: 'तरुण', utkarsh: 'उत्कर्ष', vinod: 'विनोद', vipin: 'विपिन',
  yogesh: 'योगेश', lokesh: 'लोकेश', kamlesh: 'कमलेश', brijesh: 'बृजेश', jitendra: 'जितेंद्र', narendra: 'नरेंद्र', surendra: 'सुरेंद्र', mahendra: 'महेंद्र', rajendra: 'राजेंद्र',
  devendra: 'देवेंद्र', shailendra: 'शैलेंद्र', dharmendra: 'धर्मेंद्र', ashish: 'आशीष', sandeep: 'संदीप', kuldeep: 'कुलदीप', mandeep: 'मनदीप', gurpreet: 'गुरप्रीत',
  harpreet: 'हरप्रीत', priya: 'प्रिया', pooja: 'पूजा', puja: 'पूजा', neha: 'नेहा', anjali: 'अंजलि', sneha: 'स्नेहा', kavita: 'कविता', sunita: 'सुनीता', anita: 'अनीता',
  geeta: 'गीता', gita: 'गीता', sita: 'सीता', seeta: 'सीता', radha: 'राधा', lakshmi: 'लक्ष्मी', laxmi: 'लक्ष्मी', meena: 'मीना', rekha: 'रेखा', shweta: 'श्वेता', swati: 'स्वाति',
  divya: 'दिव्या', nisha: 'निशा', ritu: 'रितु', shalini: 'शालिनी', sonia: 'सोनिया', ananya: 'अनन्या', aarti: 'आरती', arti: 'आरती', jyoti: 'ज्योति', kiran: 'किरण',
  preeti: 'प्रीति', priti: 'प्रीति', rashmi: 'रश्मि', poonam: 'पूनम', suman: 'सुमन', usha: 'उषा', asha: 'आशा', manisha: 'मनीषा', monika: 'मोनिका', komal: 'कोमल',
  kajal: 'काजल', payal: 'पायल', riya: 'रिया', tanvi: 'तन्वी', shruti: 'श्रुति', isha: 'ईशा', khushi: 'ख़ुशी', sakshi: 'साक्षी', simran: 'सिमरन', aditi: 'अदिति',
  ankita: 'अंकिता', bhavna: 'भावना', deepa: 'दीपा', deepika: 'दीपिका', hema: 'हेमा', jaya: 'जया', mamta: 'ममता', nidhi: 'निधि', pallavi: 'पल्लवी', rachna: 'रचना',
  sapna: 'सपना', savita: 'सविता', shilpa: 'शिल्पा', smita: 'स्मिता', vandana: 'वंदना', varsha: 'वर्षा', mohammad: 'मोहम्मद', mohammed: 'मोहम्मद', imran: 'इमरान',
  apurva: 'अपूर्वा', apoorva: 'अपूर्वा', smriti: 'स्मृति', kriti: 'कृति', srishti: 'सृष्टि', rishi: 'ऋषि', tanaji: 'तानाजी', bhau: 'भाऊ', rajabhau: 'राजाभाऊ', atul: 'अतुल',
  salman: 'सलमान', irfan: 'इरफ़ान', farhan: 'फ़रहान', ayesha: 'आयशा', fatima: 'फ़ातिमा', zoya: 'ज़ोया',
};
var AP_HINDI_LETTERS = { a: 'ए', b: 'बी', c: 'सी', d: 'डी', e: 'ई', f: 'एफ़', g: 'जी', h: 'एच', i: 'आई', j: 'जे', k: 'के', l: 'एल', m: 'एम', n: 'एन', o: 'ओ', p: 'पी', q: 'क्यू', r: 'आर', s: 'एस', t: 'टी', u: 'यू', v: 'वी', w: 'डब्ल्यू', x: 'एक्स', y: 'वाई', z: 'ज़ेड' };
var AP_HINDI_CONS = [['chh', 'छ'], ['ksh', 'क्ष'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['ck', 'क'],
  ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'],
  ['s', 'स'], ['h', 'ह'], ['f', 'फ़'], ['z', 'ज़'], ['q', 'क'], ['x', 'क्स']];
var AP_HINDI_VOW = [['aa', 'आ', 'ा'], ['ai', 'ऐ', 'ै'], ['au', 'औ', 'ौ'], ['ee', 'ई', 'ी'], ['ii', 'ई', 'ी'], ['oo', 'ऊ', 'ू'], ['ou', 'औ', 'ौ'], ['ei', 'ए', 'े'], ['ey', 'ए', 'े'],
  ['a', 'अ', ''], ['e', 'ए', 'े'], ['i', 'इ', 'ि'], ['o', 'ओ', 'ो'], ['u', 'उ', 'ु']];
/** One Latin word spelt by sound. */
function apHindiSound(w) {
  if (/(or|ur|in)e$/.test(w) && w.length > 4) w = w.slice(0, -1);   // a silent final e (Kishore → किशोर); Shinde, Badadhe keep it
  if (/[^aeiouy]y$/.test(w)) w = w.slice(0, -1) + 'ee';   // Sunny → सन्नी
  var noA = /ndra$|ntra$/.test(w);   // Jitendra → जितेंद्र, not जितेंद्रा
  var out = '', i = 0, pend = false, prevN = false;   // pend: the last letter was a consonant with no vowel yet
  while (i < w.length) {
    var v = null, c = null, k;
    for (k = 0; k < AP_HINDI_VOW.length; k++) if (w.substr(i, AP_HINDI_VOW[k][0].length) === AP_HINDI_VOW[k][0]) { v = AP_HINDI_VOW[k]; break; }
    if (v) {
      var end = i + v[0].length >= w.length;
      if (pend) out += end && v[0] === 'a' ? (noA ? '' : 'ा') : end && v[0] === 'i' ? 'ी' : v[2];
      else out += v[1];
      i += v[0].length; pend = false; prevN = false; continue;
    }
    for (k = 0; k < AP_HINDI_CONS.length; k++) if (w.substr(i, AP_HINDI_CONS[k][0].length) === AP_HINDI_CONS[k][0]) { c = AP_HINDI_CONS[k]; break; }
    if (!c) { out += w.charAt(i); i++; pend = false; prevN = false; continue; }
    if (pend) {
      if (prevN && 'yrhvwnm'.indexOf(c[0].charAt(0)) < 0) out = out.slice(0, -1) + 'ं';   // n/m before a consonant: anusvara (Shankar → शंकर)
      else out += '्';
    }
    out += c[1]; prevN = c[0] === 'n' || (c[0] === 'm' && 'pb'.indexOf(w.charAt(i + 1)) >= 0); pend = true; i += c[0].length;
  }
  return out;
}
/** A name or label in Devanagari (Hindi screens); anything that is not a Latin word stays as it is. */
function apHindiName(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[A-Za-z]+(?:\.[A-Za-z]+)*/g, function (word) {
    var low = word.toLowerCase();
    if (AP_HINDI_WORDS.hasOwnProperty(low)) return AP_HINDI_WORDS[low];
    if (/^[A-Z]{2,4}$/.test(word)) return word.split('').map(function (x) { return AP_HINDI_LETTERS[x.toLowerCase()]; }).join('');
    if (word.length === 1) return AP_HINDI_LETTERS[low] || word;
    return low.split('.').map(apHindiSound).join('.');
  });
}
// HINDI-NAMES:END
