// TEMPORARY — for testing the LLM orchestrator's grounding behavior 
// offline. This text is modeled closely on REAL BKK advisory content 
// observed during earlier live testing (wheat storage advisories), 
// reproduced here for offline stress-testing only. NOT a replacement 
// for testing against the live database.

export const SAMPLE_ADVISORIES = [
  {
    cropTitle: 'Wheat Irrigated',
    text: 'معزز کاشتکار! گندم کے بھڑولوں میں گولیاں رکھنے کے بعد بھڑولوں کو ہوا بند کردیں تاکہ زہریلی گیس باہر نہ نکلے، لہٰذا گولیاں رکھنے کے فوراَ بعد ہوا بند کرنے کے لئے دانے ڈالنے اور دانے نکالنے والی دونوں جگہوں کو اچھی طرح سے سیل بند کر دیں۔ بھڑولے کو ہوا بند کرنے کے بعد دو ہفتے تک نہ کھولیں۔',
  },
  {
    cropTitle: 'Wheat Irrigated',
    text: 'معزز کاشتکار! ذخیرہ شدہ گندم میں ایلومینیم فاسفائیڈ کی گولیاں رکھنے سے گندم نقصان دہ کیڑوں کے حملہ سے محفوظ رہتی ہے، مگر جب مون سون کی بارشوں سے ہوا میں نمی کی مقدار ایک خاص حد سے زیادہ بڑھتی ہے تب گندم میں نقصان دہ کیڑے جیسا کہ کھپرا، سُسری وغیرہ کے حملہ کا امکان بڑھ جاتا ہے۔',
  },
  {
    cropTitle: 'Wheat Irrigated',
    text: 'معزز کاشتکار! ذخیرہ شدہ گندم کو کھپرا بیٹل اور سرخ بھونڈی نقصان پہنچاتی ہیں۔ کھپرا بیٹل گودام میں دانوں کی اُوپر والی سطح پر کثرت سے موجود ہوتی ہے، شدید حملہ کی صورت میں دانے خالی اور صرف چھلکا باقی رہ جاتا ہے۔ لہٰذا ان کیڑوں کے حملہ سے بچاؤ کے لئے گودام کی سال میں دو مرتبه فیومیگیشن یعنی دھونی لازمی کریں۔',
  },
]
