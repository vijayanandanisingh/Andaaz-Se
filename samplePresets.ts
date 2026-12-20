export interface SamplePreset {
  id: string;
  title: string;
  subtitle: string;
  cookName: string;
  regionHint: string;
  languageHint: string;
  dishHint: string;
  coverImage: string;
  sampleAssetPaths: Array<{ timestamp: string; path: string; label: string }>;
  transcriptText: string;
  whatItDemonstrates: string;
}

export const HERO_IMAGE = "/src/assets/images/hero_kitchen_hands_1797651501670.jpg";

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "dal-tadka",
    title: "Ghee-Garlic Dal Tadka",
    subtitle: "Hinglish narration · Spoken vs visual mismatch · Unmeasured cues",
    cookName: "Dadi Savita Devi",
    regionHint: "Uttar Pradesh / North Indian home style",
    languageHint: "Hinglish (Hindi + English)",
    dishHint: "Yellow Dal Tadka (Toor Dal)",
    coverImage: "/src/assets/images/sample_tadka_dal_1797651502290.jpg",
    sampleAssetPaths: [
      {
        timestamp: "00:38",
        path: "/src/assets/images/sample_tadka_dal_1797651502290.jpg",
        label: "Final tadka pour over simmered yellow dal",
      },
    ],
    whatItDemonstrates:
      "Preserves 'chutki bhar hing' & 'thoda sa namak', detects visual-only ginger juliennes & cream swirl not mentioned in speech, and asks for dal soak/whistle clarifications.",
    transcriptText: `00:00 — "Aaj hum bilkul ghar wali simple dal bana rahe hain. Arhar ki dal ko achhe se dho ke, thoda sa namak aur haldi daal ke ubaal liya hai."
00:14 — "Ab yeh chhote steel ke tadka pan mein desi ghee garam karo. Ghee bahut zyada garam nahi hona chahiye, nahi toh lehsun jal jayega."
00:21 — "Sabse pehle chutki bhar hing aur ek chammach jeera daalenge. Jab tak jeera chatakne na lage aur colour halka brown na ho, rukna."
00:29 — "Ab kati hui lehsun daal ke dheemi aanch pe bhuno, aur do sukhi laal mirch tod ke daal do."
00:38 — "Bas! Ab yeh garam tadka seedha dal ke upar daal ke turant dhak dena — khushboo andar rehni chahiye."`,
  },
  {
    id: "indori-poha",
    title: "Iron Kadhai Morning Poha",
    subtitle: "Hindi & English mix · Traditional texture cues · Missing quantities",
    cookName: "Kaki Meera Joshi",
    regionHint: "Madhya Pradesh (Indori home kitchen)",
    languageHint: "Hinglish / Hindi",
    dishHint: "Kanda / Roasted Peanut Poha",
    coverImage: "/src/assets/images/sample_poha_kadhai_1797651501931.jpg",
    sampleAssetPaths: [
      {
        timestamp: "00:46",
        path: "/src/assets/images/sample_poha_kadhai_1797651501931.jpg",
        label: "Tossing turmeric-tinted poha with peanuts, curry leaves, and coriander in seasoned iron kadhai",
      },
    ],
    whatItDemonstrates:
      "Flags 'moongfali', curry leaves, and coriander visible in the iron kadhai while speech only mentions mustard seeds and turmeric. Preserves 'khila-khila' texture test.",
    transcriptText: `00:00 — "Poha ko zyada der paani mein mat bhigona, bas chhalni mein do baar dho ke rakh do — warna chipak jayega. Poha khila-khila rehna chahiye."
00:16 — "Lohe ki kadhai mein thoda tel garam karke rai daalenge. Jab rai phootne lage tab pyaaz aur hari mirch daal dena."
00:28 — "Ab haldi aur thoda sa namak. Achhe se milao, par zyada tezi se mat chalana warna daane toot jayenge."
00:46 — "Poha daal ke dheere-dheere neeche se upar ulat-pulat karo. Do minute dhak ke steam lagao, bas taiyaar."`,
  },
  {
    id: "pickle-masala",
    title: "Sun-Cured Pickle Masala",
    subtitle: "Heirloom spice ratio · Traditional stone mortar technique",
    cookName: "Nani Kamla Agarwal",
    regionHint: "Rajasthani family method",
    languageHint: "Hindi + Hinglish",
    dishHint: "Achaar ka Masala (Coarse Pickling Blend)",
    coverImage: "/src/assets/images/sample_pickle_spices_1797651502768.jpg",
    sampleAssetPaths: [
      {
        timestamp: "00:18",
        path: "/src/assets/images/sample_pickle_spices_1797651502768.jpg",
        label: "Unroasted whole spices in katoris, crushed spices in stone mortar, and mustard oil cruet",
      },
    ],
    whatItDemonstrates:
      "Spots unmentioned whole nigella (kalonji), yellow mustard, fennel, fenugreek, and red chilli flakes across katoris while preserving 'dardara peesna' and flagging exact ratios as needing clarification.",
    transcriptText: `00:00 — "Achaar ka masala kabhi mixie mein mahin mat peesna! Patthar ke khalbhatte mein dardara kootna hai, tabhi oil mein swaad aata hai."
00:12 — "Saunf aur methi ko halka dhoop dikha ke sukha lo, bhunna nahi hai — warna kadwapan aa jayega."
00:18 — "Yeh saare masale hum katori ke hisaab se lete hain, par kalonji sabse kam dalegi aur sarson sabse zyada."
00:34 — "Baad mein sarson ka tel andaaz se daal ke garam karke thanda karo aur mila do."`,
  },
];
