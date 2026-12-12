import { WritingTone } from '../types';

export interface SampleSpeechPrompt {
  id: string;
  language: string;
  langCode: string;
  title: string;
  speechText: string;
  description: string;
}

export const SAMPLE_SPEECH_DATA: SampleSpeechPrompt[] = [
  {
    id: 'sample-ta-1',
    language: 'Tamil',
    langCode: 'ta-IN',
    title: 'வணிக கூட்டம் (Business Meeting)',
    speechText: 'வணக்கம், நாளைய சந்திப்பு மாலை 4 மணிக்கு திட்டமிடப்பட்டுள்ளது. அனைத்து திட்ட அறிக்கைகளையும் தயார் செய்து எடுத்து வாருங்கள்.',
    description: 'Tamil business scheduling with project status update',
  },
  {
    id: 'sample-ta-2',
    language: 'Tamil',
    langCode: 'ta-IN',
    title: 'வழக்கமான உரையாடல் (Daily Chat)',
    speechText: 'வணக்கம், எப்படி இருக்கிறீர்கள்? நான் நன்றாக இருக்கிறேன்.',
    description: 'Everyday greeting and well-being inquiry in Tamil',
  },
  {
    id: 'sample-hi-1',
    language: 'Hindi',
    langCode: 'hi-IN',
    title: 'क्लाइंट फॉलो-अप (Client Follow-up)',
    speechText: 'नमस्ते सर, हमने नया प्रपोजल तैयार कर लिया है। कृपया इसे देखकर अपनी प्रतिक्रिया दें ताकि हम आगे की प्रक्रिया शुरू कर सकें।',
    description: 'Hindi client proposal delivery and follow up',
  },
  {
    id: 'sample-te-1',
    language: 'Telugu',
    langCode: 'te-IN',
    title: 'ప్రాజెక్ట్ నవీకరణ (Project Update)',
    speechText: 'నమస్కారం, మా బృందం మొదటి దశను పూర్తి చేసింది. దయచేసి వివరాలను పరిశీలించి ఆమోదం తెలపండి.',
    description: 'Telugu project phase 1 completion and sign-off',
  },
  {
    id: 'sample-ml-1',
    language: 'Malayalam',
    langCode: 'ml-IN',
    title: 'മീറ്റിംഗ് സമയം (Meeting Confirmation)',
    speechText: 'നമസ്കാരം, നാളത്തെ കോൺഫറൻസ് സമയം രാവിലെ 10 മണിക്ക് മാറ്റിവെച്ചിട്ടുണ്ട്. എല്ലാവരും കൃത്യസമയത്ത് എത്തിച്ചേരുമെന്ന് പ്രതീക്ഷിക്കുന്നു.',
    description: 'Malayalam conference timing reschedule notice',
  },
  {
    id: 'sample-kn-1',
    language: 'Kannada',
    langCode: 'kn-IN',
    title: 'ಪ್ರಾಜೆಕ್ಟ್ ಸಭೆ (Project Sync)',
    speechText: 'ನಮಸ್ಕಾರ, ನಾಳೆ ಬೆಳಿಗ್ಗೆ 10 ಗಂಟೆಗೆ ಪ್ರಾಜೆಕ್ಟ್ ಮೀಟಿಂಗ್ ಇದೆ. ದಯವಿಟ್ಟು ಎಲ್ಲಾ ರಿಪೋರ್ಟ್ ತಯಾರು ಮಾಡಿ ಇಡಿ.',
    description: 'Kannada morning project sync and report reminder',
  },
  {
    id: 'sample-es-1',
    language: 'Spanish',
    langCode: 'es-ES',
    title: 'Actualización Rápida (Client Update)',
    speechText: 'Hola equipo, ya terminamos la propuesta para el cliente. Por favor revísenla antes de la reunión de mañana.',
    description: 'Spanish team proposal review notice',
  },
  {
    id: 'sample-en-1',
    language: 'English (IN)',
    langCode: 'en-IN',
    title: 'Quick WhatsApp / Slack Draft',
    speechText: 'Hey team, just wanted to check if the presentation deck for tomorrow morning is finalized. Let me know if you need any edits from my end.',
    description: 'Everyday workplace communication in English',
  },
];

// Normalize colloquial spoken phrases to written literary forms for higher translation accuracy
export function normalizeSpeechForTranslation(text: string, sourceLang: string): string {
  const sl = sourceLang.split('-')[0].toLowerCase();
  if (sl === 'ta') {
    const replacements: [string, string][] = [
      ['எப்படி இருக்க', 'எப்படி இருக்கிறாய்'],
      ['சாப்டியா', 'சாப்பிட்டாயா'],
      ['சாப்பிட்டியா', 'சாப்பிட்டாயா'],
      ['சாப்டீங்களா', 'சாப்பிட்டீர்களா'],
      ['சாப்பிட்டீங்களா', 'சாப்பிட்டீர்களா'],
      ['என்ன பண்ற', 'என்ன செய்கிறாய்'],
      ['என்ன பண்றீங்க', 'என்ன செய்கிறீர்கள்'],
      ['எங்க இருக்க', 'எங்கே இருக்கிறாய்'],
      ['எங்க இருக்கீங்க', 'எங்கே இருக்கிறீர்கள்'],
      ['மக்கா', 'நண்பா'],
      ['மச்சி', 'நண்பா'],
      ['வீட்டுக்கு வருவ', 'வீட்டிற்கு வருவாய்'],
      ['வீட்டுக்கு வருவீங்க', 'வீட்டிற்கு வருவீர்கள்'],
      ['நல்லா இருக்கு', 'நன்றாக இருக்கிறது'],
      ['நல்லா இருக்கேன்', 'நன்றாக இருக்கிறேன்'],
      ['சூப்பரா இருக்கு', 'அற்புதமாக இருக்கிறது'],
      ['சூப்பரா பண்றியே', 'அற்புதமாக செய்கிறாயே'],
      ['பேசுற', 'பேசுகிற'],
      ['சொல்ற', 'சொல்கிற'],
      ['பண்ற', 'செய்கிற'],
      ['பண்ணுவியா', 'செய்வாயா'],
      ['பண்றியே', 'செய்கிறாயே'],
      ['இருக்கியா', 'இருக்கிறாயா'],
      ['இருக்கேன்', 'இருக்கிறேன்'],
      ['கேக்குதா', 'கேட்கிறதா'],
      ['புரியுதா', 'புரிகிறதா'],
      ['வர்றியா', 'வருகிறாயா'],
      ['போறியா', 'போகிறாயா'],
      ['ரொம்ப தேங்க்ஸ்', 'மிக்க நன்றி'],
    ];
    let result = text;
    for (const [colloquial, formal] of replacements) {
      result = result.split(colloquial).join(formal);
    }
    // Expand common Latin-script Tanglish terms when speaking/typing code-mixed Tamil + English
    const tanglishPairs: [RegExp, string][] = [
      [/\bnaalaikku\b/gi, 'tomorrow'],
      [/\bnaan\b/gi, 'I'],
      [/\beppo\b/gi, 'when'],
      [/\bvarala\b/gi, 'will not come'],
      [/\bvaruren\b/gi, 'am coming'],
      [/\bvenum\b/gi, 'need'],
      [/\bvendaam\b/gi, 'do not need'],
      [/\bkonjam\b/gi, 'a little'],
      [/\bromba thanks\b/gi, 'thank you very much'],
      [/\bsollunga\b/gi, 'please tell'],
      [/\banupunga\b/gi, 'please send'],
      [/\benaku\b/gi, 'to me'],
      [/\bmudinjiduchu\b/gi, 'is finished'],
      [/\bpannuren\b/gi, 'will do'],
    ];
    for (const [pattern, eng] of tanglishPairs) {
      result = result.replace(pattern, eng);
    }
    return result;
  }
  if (sl === 'hi') {
    const hinglishPairs: [RegExp, string][] = [
      [/\bkal subah\b/gi, 'tomorrow morning'],
      [/\bbaje\b/gi, "o'clock"],
      [/\bbhej dunga\b/gi, 'will send'],
      [/\bthik hai\b/gi, 'okay'],
      [/\bkar dunga\b/gi, 'will do'],
      [/\baaj sham\b/gi, 'this evening'],
      [/\bjaldi\b/gi, 'quickly'],
      [/\bkya hal hai\b/gi, 'how are you'],
    ];
    let result = text;
    for (const [pattern, eng] of hinglishPairs) {
      result = result.replace(pattern, eng);
    }
    return result;
  }
  if (sl === 'kn') {
    const kanglishPairs: [RegExp, string][] = [
      [/\bnaale\b/gi, 'tomorrow'],
      [/\bnaanu\b/gi, 'I'],
      [/\bbaralla\b/gi, 'will not come'],
      [/\bbeku\b/gi, 'need'],
      [/\bmaadtini\b/gi, 'will do'],
      [/\bkalsi\b/gi, 'please send'],
    ];
    let result = text;
    for (const [pattern, eng] of kanglishPairs) {
      result = result.replace(pattern, eng);
    }
    return result;
  }
  return text;
}

const translationCache = new Map<string, string>();

export function detectTextScript(text: string): 'ta' | 'hi' | 'te' | 'ml' | 'kn' | 'en' {
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
  return 'en';
}

function stripToneWrapper(text: string): string {
  let s = text.trim();
  // English wrappers
  s = s.replace(/^Dear Team,\s+Regarding our update:\s*/i, '');
  s = s.replace(/\s+Please review at your earliest convenience and let me know if any further details are required\.\s+Best regards,$/i, '');
  s = s.replace(/^Hey there!\s*😊\s*Just wanted to share:\s*/i, '');
  s = s.replace(/\s*Hope this sounds good, let me know!\s*✨$/i, '');
  s = s.replace(/^Action Item:\s*/i, '');
  s = s.replace(/^To Whom It May Concern,\s+Kindly note the following matter:\s*/i, '');
  s = s.replace(/\s+Your prompt attention and acknowledgment would be greatly appreciated\.\s+Sincerely,$/i, '');
  // Tamil wrappers
  s = s.replace(/^மதிப்பிற்குரிய குழுவினரே,\s+நமது புதுப்பிப்பு குறித்து:\s*/i, '');
  s = s.replace(/\s+இதைப் பரிசீலித்து உங்கள் கருத்துக்களை விரைவில் பகிருமாறு கேட்டுக்கொள்கிறேன்\.\s+நன்றியுடன்,$/i, '');
  s = s.replace(/^வணக்கம் நண்பா!\s*😊\s*ஒரு சிறிய தகவல்:\s*/i, '');
  s = s.replace(/\s*பார்த்துவிட்டு எப்படி இருக்குனு சொல்லுங்க!\s*✨$/i, '');
  s = s.replace(/^செயல் குறிப்பு:\s*/i, '');
  s = s.replace(/^மதிப்பிற்குரியவர்களே,\s+தயவுசெய்து பின்வரும் தகவலைக் கவனத்தில் கொள்ளவும்:\s*/i, '');
  s = s.replace(/\s+தங்களின் உடனடி நடவடிக்கைக்கும் ஒத்துழைப்புக்கும் நன்றி\.\s+இங்ஙனம்,$/i, '');
  s = s.replace(/^\[Tone:[^\]]+\]\s*/i, '');
  return s.trim();
}

function formatSentenceClean(text: string, lang: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (lang === 'en') {
    const cap = cleaned
      .replace(/^[a-z]/, (c) => c.toUpperCase())
      .replace(/([.?!])\s*([a-z])/g, (_, p, c) => `${p} ${c.toUpperCase()}`);
    return /[.!?]$/.test(cap) ? cap : `${cap}.`;
  }
  return /[.!?।]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 2800): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
}

export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string> {
  let clean = text?.trim();
  if (!clean) return '';

  const configuredSl = (sourceLang || 'auto').split('-')[0].toLowerCase();
  const tl = (targetLang || 'en').split('-')[0].toLowerCase();
  const detectedScript = detectTextScript(clean);

  // Determine actual input language so typing Tamil OR English always outputs in targetLang
  let sl = configuredSl;
  if (detectedScript !== 'en') {
    if (detectedScript === tl) {
      return normalizeSpeechForTranslation(clean, tl);
    }
    sl = detectedScript;
  } else {
    if (tl === 'en' && configuredSl === 'en') {
      return clean;
    }
    sl = configuredSl === tl ? 'en' : configuredSl === 'auto' ? 'en' : configuredSl;
  }

  clean = normalizeSpeechForTranslation(clean, sl);
  const cacheKey = `${sl}|${tl}|${clean}`;
  const cached = translationCache.get(cacheKey);
  if (cached) return cached;

  // Race fastest translation engines in parallel for minimum latency
  const fetchGtx = async (): Promise<string> => {
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetchWithTimeout(gtxUrl, {}, 2800);
    if (!res.ok) throw new Error('GTX failed');
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      let translated = '';
      for (const item of data[0]) {
        if (item && item[0]) translated += item[0];
      }
      if (translated.trim()) return translated.trim();
    }
    throw new Error('GTX empty');
  };

  const fetchChromeEx = async (): Promise<string> => {
    const gUrl = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${sl}&tl=${tl}&q=${encodeURIComponent(clean)}`;
    const gRes = await fetchWithTimeout(gUrl, {}, 2800);
    if (!gRes.ok) throw new Error('ChromeEx failed');
    const gData = await gRes.json();
    if (Array.isArray(gData) && gData[0]) {
      const txt = String(gData[0]).trim();
      if (txt) return txt;
    }
    throw new Error('ChromeEx empty');
  };

  try {
    const fastest = await Promise.any([fetchGtx(), fetchChromeEx()]);
    if (fastest) {
      translationCache.set(cacheKey, fastest);
      return fastest;
    }
  } catch (parallelErr) {
    console.warn('Primary parallel translate failed, using fallback:', parallelErr);
  }

  // Backup 1: Local / Vercel proxy /api/translate (only when hosted on http/https web, not Android local asset origin)
  const isAndroidLocal =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' || window.location.hostname === 'appassets.androidplatform.net');

  if (!isAndroidLocal) {
    try {
      const res = await fetchWithTimeout(`/api/translate?sl=${sl}&tl=${tl}&q=${encodeURIComponent(clean)}`, {}, 2600);
      if (res.ok) {
        const data = await res.json();
        if (data.translatedText && data.translatedText.trim()) {
          const result = data.translatedText.trim();
          translationCache.set(cacheKey, result);
          return result;
        }
      }
    } catch (err) {
      console.warn('Local proxy fallback error:', err);
    }
  }

  // Backup 2: MyMemory Universal Translation API
  try {
    const mmSl = sl === 'auto' ? 'en' : sl;
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${mmSl}|${tl}`;
    const mmRes = await fetchWithTimeout(mmUrl, {}, 3000);
    if (mmRes.ok) {
      const mmData = await mmRes.json();
      if (mmData && mmData.responseData && mmData.responseData.translatedText) {
        const result = mmData.responseData.translatedText.trim();
        if (result && !result.toLowerCase().includes('quota exceeded')) {
          translationCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch (mmErr) {
    console.warn('MyMemory translation error:', mmErr);
  }

  return clean;
}

export async function rewriteTextTone(
  text: string,
  tone: WritingTone,
  customInstruction?: string,
  targetLang?: string,
  sourceLang?: string
): Promise<string> {
  const rawClean = stripToneWrapper(text);
  if (!rawClean) return '';

  const tl = (targetLang || sourceLang || detectTextScript(rawClean)).split('-')[0].toLowerCase();

  // Ensure core content is translated into the desired output language (even if user typed in English or Tamil)
  const coreInTarget = await translateText(rawClean, sourceLang || 'auto', tl);
  const clean = formatSentenceClean(coreInTarget, tl);

  // Only probe local Go backend when running on localhost:8080 dev environment
  const isLocalHost =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (isLocalHost) {
    try {
      const res = await fetchWithTimeout(
        'http://localhost:8080/api/rewrite',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            tone: tone,
            target_lang: tl,
            custom_instruction: customInstruction || '',
          }),
        },
        350
      );
      if (res.ok) {
        const data = await res.json();
        if (data.rewritten_text && data.rewritten_text.trim()) {
          return data.rewritten_text.trim();
        }
      }
    } catch {
      // Fall through immediately to native client formatter
    }
  }

  // Native Tamil tone formatting
  if (tl === 'ta') {
    const body = clean.replace(/^(Hello|Hey|Hi|Dear|வணக்கம்|ஹலோ)[^,]*,?\s*/i, '');
    switch (tone) {
      case 'grammar':
        return clean;
      case 'professional':
        return `மதிப்பிற்குரிய குழுவினரே,\n\nநமது புதுப்பிப்பு குறித்து: ${clean}\n\nஇதைப் பரிசீலித்து உங்கள் கருத்துக்களை விரைவில் பகிருமாறு கேட்டுக்கொள்கிறேன்.\n\nநன்றியுடன்,`;
      case 'friendly':
        return `வணக்கம் நண்பா! 😊 ஒரு சிறிய தகவல்: ${clean} பார்த்துவிட்டு எப்படி இருக்குனு சொல்லுங்க! ✨`;
      case 'concise':
        return `செயல் குறிப்பு: ${body}`;
      case 'formal':
        return `மதிப்பிற்குரியவர்களே,\n\nதயவுசெய்து பின்வரும் தகவலைக் கவனத்தில் கொள்ளவும்: ${clean}\n\nதங்களின் உடனடி நடவடிக்கைக்கும் ஒத்துழைப்புக்கும் நன்றி.\n\nஇங்ஙனம்,`;
      case 'custom': {
        const instr = customInstruction
          ? await translateText(customInstruction, 'auto', 'ta')
          : 'சிறப்பு நடை';
        return `[${instr}]\n${clean}`;
      }
      default:
        return clean;
    }
  }

  // Format English structure first
  let englishFormatted = clean;
  switch (tone) {
    case 'grammar':
      englishFormatted = clean;
      break;
    case 'professional':
      englishFormatted = `Dear Team,\n\nRegarding our update: ${clean}\n\nPlease review at your earliest convenience and let me know if any further details are required.\n\nBest regards,`;
      break;
    case 'friendly':
      englishFormatted = `Hey there! 😊 Just wanted to share: ${clean} Hope this sounds good, let me know! ✨`;
      break;
    case 'concise':
      englishFormatted = `Action Item: ${clean.replace(/^(Hello|Hey|Hi|Dear|வணக்கம்|नमस्ते|నమస్కారం|നമസ്കാരം)[^,]*,?\s*/i, '')}`;
      break;
    case 'formal':
      englishFormatted = `To Whom It May Concern,\n\nKindly note the following matter: ${clean}\n\nYour prompt attention and acknowledgment would be greatly appreciated.\n\nSincerely,`;
      break;
    case 'custom': {
      const instr = customInstruction || 'Refined tone';
      englishFormatted = `[Tone: ${instr}]\n${clean}`;
      break;
    }
    default:
      englishFormatted = clean;
  }

  if (tl === 'en') {
    return englishFormatted;
  }

  // For Hindi / Telugu / Malayalam output in Rewrite mode, translate tone wrapper cleanly into target language
  if (tone === 'grammar' || tone === 'custom') {
    return englishFormatted;
  }
  return await translateText(englishFormatted, 'en', tl);
}
