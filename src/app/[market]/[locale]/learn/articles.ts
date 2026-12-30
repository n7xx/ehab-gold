/** EG-076: three original editorial guides. Written for Ehab Gold; no copied text, prices, or competitor material. */
export interface LearnArticle {
  slug: string;
  tagAr: string;
  tagEn: string;
  titleAr: string;
  titleEn: string;
  excerptAr: string;
  excerptEn: string;
  bodyAr: string[];
  bodyEn: string[];
  reviewedAt: string;
  cta: Array<{ href: string; labelAr: string; labelEn: string }>;
}

export const LEARN_ARTICLES: LearnArticle[] = [
  {
    slug: "screen-price-vs-invoice-price",
    tagAr: "التسعير",
    tagEn: "Pricing",
    titleAr: "إيه الفرق بين سعر الشاشة وسعر الفاتورة؟",
    titleEn: "Screen price vs invoice price: what is the difference?",
    excerptAr: "سعر الشاشة للمعدن الخام فقط، والفاتورة تجمع الوزن الصافي والمصنعية والفصوص والرسوم المعلنة.",
    excerptEn: "The board rate is raw metal only; the invoice adds net weight, workmanship, stones, and declared fees.",
    bodyAr: [
      "سعر الشاشة اللي بتشوفه في صفحة الأسعار هو سعر جرام العيار للمعدن فقط، من غير مصنعية ولا فصوص ولا تغليف ولا توصيل. عشان كده خاتم وزنه 5 جم عيار 21 مش هيبقى سعره 5 في سعر الجرام وخلاص.",
      "سعر الفاتورة بيتبني على أجزاء منفصلة تقدر تراجعها: الوزن الصافي للذهب بعد خصم وزن الفصوص والمكونات غير الذهبية، مضروبًا في سعر جرام العيار لحظة إصدار عرض السعر، ثم المصنعية بطريقتها المعلنة للقطعة، ثم قيمة الفصوص إن وجدت، ثم أي رسوم إضافية معلنة قبل الدفع. لا يُضرب معامل النقاء مرة تانية على سعر عيار جاهز.",
      "قبل ما تدفع، اطلب تشوف كل جزء لوحده: الوزن الإجمالي، وزن الفصوص، الوزن الصافي، سعر الجرام وتوقيته، والمصنعية. لو جزء مش واضح، اسأل عنه قبل التأكيد، لأن عرض السعر المثبت له مدة صلاحية وبعدها ممكن يتجدد بسعر السوق الجديد.",
      "جرّب بنفسك: قارن سعر الشاشة في صفحة الأسعار، واقرأ منهجية التسعير بالأرقام، واستخدم حاسبة الذهب لتقدير تكلفة قطعة بالوزن قبل ما تيجي الفرع.",
    ],
    bodyEn: [
      "The board rate on the prices page is the per-gram metal price for that karat only, before workmanship, stones, gift wrap, or delivery. That is why a 5g 21K ring is not simply five times the gram rate.",
      "The invoice is built from separable parts you can audit: net gold weight after deducting stones and non-gold components, multiplied by the karat gram rate at quote time, plus workmanship by its declared rule, plus stone value if any, plus any fees declared before payment. Purity is never applied twice to a ready karat rate.",
      "Before paying, ask to see each part: gross weight, stone weight, net weight, the gram rate and its timestamp, and workmanship. A locked quote has a validity window; after it expires it may be reissued at the new market rate.",
      "Try it yourself: compare the board rate, read the pricing methodology, and use the gold calculator to estimate a piece by weight before visiting.",
    ],
    reviewedAt: "2026-12-30",
    cta: [
      { href: "/pricing-methodology", labelAr: "منهجية التسعير بالأرقام", labelEn: "Pricing methodology" },
      { href: "/calculators/gold", labelAr: "حاسبة الذهب", labelEn: "Gold calculator" },
      { href: "/prices", labelAr: "أسعار اليوم", labelEn: "Today's prices" },
    ],
  },
  {
    slug: "sovereign-vs-bar-same-budget",
    tagAr: "سبائك وجنيهات",
    tagEn: "Bullion",
    titleAr: "جنيه ولا سبيكة بنفس الميزانية؟",
    titleEn: "Sovereign coin or bar on the same budget?",
    excerptAr: "قارن العيار والوزن الصافي والتكلفة النهائية للجرام وسهولة البيع الجزئي، من غير وعود ربح.",
    excerptEn: "Compare karat, net weight, all-in per-gram cost, and partial resale flexibility, with no return promises.",
    bodyAr: [
      "الجنيه الذهب الكامل عيار 21 ووزنه 8 جم، وله أنصاف وأرباع. السبيكة غالبًا عيار 24 وبأوزان متدرجة من جرام واحد لأعلى. اختلاف العيار يعني اختلاف نسبة الذهب الصافي في الجرام، فلا تقارن سعر جرام 21 بسعر جرام 24 كأنهما نفس الشيء.",
      "المقارنة العادلة بنفس الميزانية تكون على: الوزن الصافي اللي هتاخده فعلًا، والتكلفة النهائية للجرام شاملة أي مصنعية أو رسوم تغليف معلنة، وهل السعر شامل من المورد ولا بتتضاف مصنعية فوقه. كل ده ظاهر في جدول مقارنة السبائك والجنيهات.",
      "فكر كمان في مرونة البيع الجزئي: قطع أصغر تسمح ببيع جزء وترك الباقي، وقطع أكبر غالبًا تكلفتها النسبية للجرام أقل. دي مفاضلة عملية، مش توصية استثمارية، وسعر الذهب بيتحرك طلوعًا ونزولًا ومفيش حد يقدر يضمن ربح.",
      "استخدم مخطط الميزانية لتقسيم مبلغك بين قطع متاحة فعلًا، وشوف الوزن الصافي والمتبقي غير المستخدم قبل أي قرار.",
    ],
    bodyEn: [
      "A full sovereign coin is 21K and 8g, with halves and quarters. Bars are usually 24K in graded weights from one gram up. Different karats mean different pure-gold content per gram, so a 21K gram and a 24K gram are not the same thing.",
      "A fair same-budget comparison looks at net weight you actually receive, all-in per-gram cost including any declared workmanship or packaging fees, and whether the price is supplier-inclusive or has workmanship added. All of that is in the bullion comparison table.",
      "Also weigh partial-resale flexibility: smaller units let you sell part and keep the rest; larger units usually carry lower relative per-gram cost. That is a practical trade-off, not investment advice; gold moves both ways and nobody can promise a return.",
      "Use the budget planner to split your amount across actually available units and see net weight and unspent remainder before deciding.",
    ],
    reviewedAt: "2026-12-30",
    cta: [
      { href: "/bullion/compare", labelAr: "قارن السبائك والجنيهات", labelEn: "Compare bullion" },
      { href: "/bullion/planner", labelAr: "مخطط الميزانية", labelEn: "Budget planner" },
    ],
  },
  {
    slug: "exchange-difference-shabka",
    tagAr: "الاستبدال",
    tagEn: "Exchange",
    titleAr: "إزاي تحسب فرق تبديل شبكتك؟",
    titleEn: "How to estimate the difference when exchanging your shabka",
    excerptAr: "قيّم ذهبك القديم بسعر شراء المحل على الوزن الصافي، وافصله تمامًا عن فاتورة القطعة الجديدة.",
    excerptEn: "Value old gold at the store buy rate on net weight, kept fully separate from the new piece invoice.",
    bodyAr: [
      "فرق التبديل = سعر القطعة الجديدة كاملًا بفاتورتها، ناقص قيمة ذهبك القديم بعد الفحص. الرقمين منفصلين: قيمة القديم لا تُخصم من المصنعية ولا تتحول لرصيد، بل تُسوّى كمبلغ مستقل في العملية.",
      "تقدير قيمة القديم قبل الزيارة: اجمع كل قطعة في صف لوحدها بعيارها ووزنها الإجمالي، واطرح وزن الفصوص والمكونات غير الذهبية عشان توصل للوزن الصافي، واضرب في سعر شراء المحل من العميل لنفس العيار. ده سعر مختلف عن سعر بيع المحل ليك، والفرق بينهم طبيعي ومعلن في صفحة الأسعار.",
      "التقدير ده استرشادي وغير ملزم للطرفين: العيار الفعلي والوزن الصافي بيتأكدوا بالفحص والميزان في الفرع، وأي اختلاف في العيار أو الفصوص بيغير الرقم. عشان كده لا تبني قرارك على التقدير وحده.",
      "ابدأ بحاسبة «دهبي يساوي كام؟» بصفوف متعددة، وبعدها احجز موعد تقييم في السيوف وخد القطع معاك للفحص الفعلي.",
    ],
    bodyEn: [
      "The exchange difference equals the new piece's full invoice minus the inspected value of your old gold. The two numbers stay separate: old-gold value is not a workmanship discount or store credit; it settles as its own amount.",
      "To estimate before visiting: list each piece in its own row with karat and gross weight, subtract stones and non-gold parts to get net weight, and multiply by the store buy-from-customer rate for that karat. That rate differs from the store sell rate, and the spread is declared on the prices page.",
      "This estimate is indicative and non-binding for both sides: actual karat and net weight are confirmed by inspection and weighing in branch, and any difference changes the figure. Do not decide on the estimate alone.",
      "Start with the multi-row \"What is my gold worth?\" calculator, then book a valuation at El-Seyouf and bring the pieces for physical inspection.",
    ],
    reviewedAt: "2026-12-30",
    cta: [
      { href: "/calculators/gold", labelAr: "حاسبة دهبي يساوي كام؟", labelEn: "Gold value calculator" },
      { href: "/exchange", labelAr: "صفحة الاستبدال", labelEn: "Exchange page" },
      { href: "/book?service=exchange_valuation", labelAr: "احجز تقييم", labelEn: "Book a valuation" },
    ],
  },
];
