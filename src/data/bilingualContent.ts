import { FarmingTopic, LanguageCode, TopicGuideItem } from "../types/farm";

export const FARM_IMAGES = {
  heroFarmland: "/src/assets/images/hero_farmland_sunrise_1797321509491.jpg",
  soilPreparation: "/src/assets/images/crop_soil_preparation_1797321509798.jpg",
  dripIrrigation: "/src/assets/images/drip_irrigation_field_1797321509277.jpg",
  cropInspection: "/src/assets/images/healthy_crop_inspection_1797321512367.jpg",
};

export const TOPIC_LABELS: Record<FarmingTopic, Record<LanguageCode, string>> = {
  "Crop Selection": {
    en: "Crop Selection",
    te: "పంట ఎంపిక",
  },
  "Soil Preparation": {
    en: "Soil Preparation",
    te: "నేల తయారీ",
  },
  Irrigation: {
    en: "Irrigation",
    te: "నీటిపారుదల",
  },
  Fertilizers: {
    en: "Fertilizers",
    te: "ఎరువులు",
  },
  "Pest Management": {
    en: "Pest Management",
    te: "చీడపీడల నివారణ",
  },
  "General Farming": {
    en: "General Farming",
    te: "సాధారణ వ్యవసాయం",
  },
};

export const UI_COPY: Record<
  LanguageCode,
  {
    navAssistant: string;
    navTopics: string;
    navMemory: string;
    newChat: string;
    signInButton: string;
    languageLabel: string;
    sidebarCardTitle: string;
    sidebarCardSubtitle: string;
    quickTopicsHeading: string;
    disclaimerHeading: string;
    disclaimerBody: string;
    welcomeTitle: string;
    welcomeSubtitle: string;
    starterHeading: string;
    inputPlaceholder: string;
    sendButton: string;
    startVoiceAria: string;
    stopVoiceAria: string;
    recordingLabel: string;
    stopAndSend: string;
    cancelRecording: string;
    transcribingStatus: string;
    thinkingStatus: string;
    copyButton: string;
    copiedButton: string;
    advisoryLabel: string;
    followUpLabel: string;
    voiceBadge: string;
    textBadge: string;
    retryButton: string;
    dismissButton: string;
    clearConfirmLabel: string;
    topicsPageTitle: string;
    topicsPageSubtitle: string;
    askThisQuestion: string;
    ragPersonalizedPrefix: string;
    ragPersonalizedSuffix: string;
    attachMenuAria: string;
    uploadPhotoLabel: string;
    uploadFileLabel: string;
    voiceListenButton: string;
    voiceLoadingButton: string;
    voiceStopButton: string;
  }
> = {
  en: {
    navAssistant: "Chat",
    navTopics: "Topics",
    navMemory: "My Farm",
    newChat: "New chat",
    signInButton: "Log in",
    languageLabel: "Language",
    sidebarCardTitle: "Farm AI",
    sidebarCardSubtitle: "Practical farming answers in English and Telugu.",
    quickTopicsHeading: "Suggested prompts",
    disclaimerHeading: "Note",
    disclaimerBody:
      "Advice depends on local soil, weather, and crop variety. Verify chemical labels and dosages with your local agricultural officer.",
    welcomeTitle: "What can I help with on your farm?",
    welcomeSubtitle:
      "Ask about crops, soil, irrigation, fertilizers, or pests in English or Telugu.",
    starterHeading: "Try asking",
    inputPlaceholder: "Message Farm AI...",
    sendButton: "Send",
    startVoiceAria: "Voice input",
    stopVoiceAria: "Stop recording and send",
    recordingLabel: "Listening...",
    stopAndSend: "Send",
    cancelRecording: "Cancel",
    transcribingStatus: "Processing your question...",
    thinkingStatus: "Thinking...",
    copyButton: "Copy",
    copiedButton: "Copied",
    advisoryLabel: "Local verification note",
    followUpLabel: "Related questions",
    voiceBadge: "Voice",
    textBadge: "Text",
    retryButton: "Try again",
    dismissButton: "Dismiss",
    clearConfirmLabel: "Started a new chat",
    topicsPageTitle: "Farming Topics",
    topicsPageSubtitle:
      "Pick any question below to start a chat right away.",
    askThisQuestion: "Ask this",
    ragPersonalizedPrefix: "Tailored using",
    ragPersonalizedSuffix: "past chats",
    attachMenuAria: "Attach photo or file",
    uploadPhotoLabel: "Upload photo",
    uploadFileLabel: "Upload file",
    voiceListenButton: "Voice",
    voiceLoadingButton: "Preparing...",
    voiceStopButton: "Stop voice",
  },
  te: {
    navAssistant: "చాట్",
    navTopics: "అంశాలు",
    navMemory: "నా పొలం",
    newChat: "కొత్త చాట్",
    signInButton: "లాగిన్",
    languageLabel: "భాష",
    sidebarCardTitle: "Farm AI",
    sidebarCardSubtitle: "తెలుగు మరియు ఇంగ్లీష్‌లో వ్యవసాయ సూచనలు.",
    quickTopicsHeading: "సూచించిన ప్రశ్నలు",
    disclaimerHeading: "గమనిక",
    disclaimerBody:
      "ఈ సూచనలు స్థానిక నేల, వాతావరణం మరియు పంట రకం మీద ఆధారపడి ఉంటాయి. మందుల మోతాదును మీ స్థానిక వ్యవసాయ అధికారితో నిర్ధారించుకోండి.",
    welcomeTitle: "ఈరోజు మీ పొలానికి ఎలా సహాయం చేయగలను?",
    welcomeSubtitle:
      "పంటలు, నేల, నీటిపారుదల, ఎరువులు లేదా చీడపీడల గురించి తెలుగు లేదా ఇంగ్లీష్‌లో అడగండి.",
    starterHeading: "ఇలా అడగండి",
    inputPlaceholder: "Farm AI ని అడగండి...",
    sendButton: "పంపు",
    startVoiceAria: "వాయిస్ ఇన్‌పుట్",
    stopVoiceAria: "రికార్డింగ్ ఆపి పంపు",
    recordingLabel: "వింటున్నాము...",
    stopAndSend: "పంపు",
    cancelRecording: "రద్దు",
    transcribingStatus: "మీ ప్రశ్నను అర్థం చేసుకుంటున్నాము...",
    thinkingStatus: "ఆలోచిస్తున్నాము...",
    copyButton: "కాపీ",
    copiedButton: "కాపీ అయింది",
    advisoryLabel: "స్థానిక నిర్ధారణ సూచన",
    followUpLabel: "తర్వాత అడగండి",
    voiceBadge: "వాయిస్",
    textBadge: "టెక్స్ట్",
    retryButton: "మళ్ళీ ప్రయత్నించు",
    dismissButton: "మూసివేయి",
    clearConfirmLabel: "కొత్త చాట్ ప్రారంభమైంది",
    topicsPageTitle: "వ్యవసాయ అంశాలు",
    topicsPageSubtitle:
      "కింది ఏ ప్రశ్ననైనా నొక్కి వెంటనే చాట్ ప్రారంభించండి.",
    askThisQuestion: "ఇది అడగండి",
    ragPersonalizedPrefix: "మీ పాత",
    ragPersonalizedSuffix: "చాట్‌ల ఆధారంగా",
    attachMenuAria: "ఫోటో లేదా ఫైల్ జత చేయండి",
    uploadPhotoLabel: "ఫోటో అప్‌లోడ్",
    uploadFileLabel: "ఫైల్ అప్‌లోడ్",
    voiceListenButton: "వాయిస్",
    voiceLoadingButton: "సిద్ధమవుతోంది...",
    voiceStopButton: "వాయిస్ ఆపు",
  },
};

export const TOPIC_GUIDES: TopicGuideItem[] = [
  {
    id: "Crop Selection",
    imageUrl: FARM_IMAGES.heroFarmland,
    imageAlt: {
      en: "Green paddy and vegetable crop rows at sunrise",
      te: "ఉదయపు ఎండలో పచ్చని వరి మరియు కూరగాయల పొలాలు",
    },
    title: {
      en: "Crop Selection",
      te: "పంట ఎంపిక",
    },
    summary: {
      en: "Match crops to your soil type, rainfall, water availability, and market season.",
      te: "మీ నేల రకం, వర్షపాతం మరియు నీటి లభ్యతకు సరిపోయే పంటలను ఎంచుకోండి.",
    },
    sampleQuestions: {
      en: [
        "Which short-duration crops suit red soil with limited borewell water?",
        "What are good crop rotation options after harvesting paddy?",
        "How do I choose between cotton and pulses for the Kharif season?",
      ],
      te: [
        "తక్కువ బోరు నీరు ఉన్న ఎర్ర నేలకు ఏ స్వల్పకాలిక పంటలు బాగుంటాయి?",
        "వరి కోత తర్వాత పంట మార్పిడికి ఏ పంటలు వేయడం మంచిది?",
        "ఖరీఫ్ సీజన్‌లో పత్తి లేదా పప్పుధాన్యాలలో ఏది ఎంచుకోవాలి?",
      ],
    },
  },
  {
    id: "Soil Preparation",
    imageUrl: FARM_IMAGES.soilPreparation,
    imageAlt: {
      en: "Dark tilled fertile soil furrows with emerging green seedlings",
      te: "దుక్కి దున్నిన సారవంతమైన నల్లరేగడి నేలలో పెరుగుతున్న మొలకలు",
    },
    title: {
      en: "Soil Preparation",
      te: "నేల తయారీ",
    },
    summary: {
      en: "Prepare healthy seedbeds with summer ploughing, organic compost, drainage, and soil testing.",
      te: "వేసవి దుక్కి, పశువుల ఎరువు, నీటి నిల్వ నివారణ మరియు భూసార పరీక్షతో నేలను సిద్ధం చేయండి.",
    },
    sampleQuestions: {
      en: [
        "How should I prepare black cotton soil before sowing chili?",
        "Why is soil testing helpful before adding fertilizers?",
        "How can I improve hard, compacted soil naturally with organic matter?",
      ],
      te: [
        "మిరప నాటే ముందు నల్లరేగడి నేలను ఎలా తయారు చేయాలి?",
        "ఎరువులు వేసే ముందు భూసార పరీక్ష ఎందుకు ఉపయోగపడుతుంది?",
        "గట్టిపడిన నేలను సహజ ఎరువులతో సారవంతంగా ఎలా మార్చాలి?",
      ],
    },
  },
  {
    id: "Irrigation",
    imageUrl: FARM_IMAGES.dripIrrigation,
    imageAlt: {
      en: "Drip irrigation tubing watering green tomato and chili rows",
      te: "టమాటా మరియు మిరప మొక్కలకు బిందు సేద్యం ద్వారా నీటిపారుదల",
    },
    title: {
      en: "Irrigation",
      te: "నీటిపారుదల",
    },
    summary: {
      en: "Save water and avoid root stress with timely morning watering and drip or furrow planning.",
      te: "ఉదయం పూట సరైన సమయంలో నీరు పెట్టడం మరియు బిందు సేద్యంతో నీటిని ఆదా చేయండి.",
    },
    sampleQuestions: {
      en: [
        "How often should I water tomato plants during flowering in hot weather?",
        "What are the practical benefits of drip irrigation for vegetable crops?",
        "How can I tell if my groundnut field is getting too much water?",
      ],
      te: [
        "ఎండకాలంలో టమాటా పూత దశలో ఎన్ని రోజులకు ఒకసారి నీరు పెట్టాలి?",
        "కూరగాయల పంటలకు బిందు సేద్యం వల్ల కలిగే లాభాలు ఏమిటి?",
        "వేరుశనగ పొలంలో నీరు ఎక్కువైందని ఎలా గుర్తించాలి?",
      ],
    },
  },
  {
    id: "Pest Management",
    imageUrl: FARM_IMAGES.cropInspection,
    imageAlt: {
      en: "Close-up of healthy green crop leaves inspected for pests",
      te: "ఆరోగ్యకరమైన పచ్చని పంట ఆకుల పరిశీలన",
    },
    title: {
      en: "Pest Management",
      te: "చీడపీడల నివారణ",
    },
    summary: {
      en: "Spot leaf curling, aphids, and stem borers early using safe integrated pest practices.",
      te: "ఆకు ముడత, పేనుబంక మరియు కాండం తొలుచు పురుగును ముందుగానే గుర్తించి సురక్షితంగా నివారించండి.",
    },
    sampleQuestions: {
      en: [
        "My chili leaves are curling upward—what should I check first?",
        "How can neem oil and yellow sticky traps help control whiteflies?",
        "What safe steps help prevent stem borer damage in paddy?",
      ],
      te: [
        "నా మిరప తోటలో ఆకులు పైకి ముడుచుకుంటున్నాయి—ముందుగా ఏమి చూడాలి?",
        "తెల్లదోమ నివారణకు వేప నూనె మరియు పసుపు జిగురు అట్టలు ఎలా ఉపయోగపడతాయి?",
        "వరిలో కాండం తొలుచు పురుగు రాకుండా ఏ జాగ్రత్తలు తీసుకోవాలి?",
      ],
    },
  },
  {
    id: "Fertilizers",
    imageAlt: {
      en: "Balanced crop nutrition guidance",
      te: "సమతుల్య పోషకాల మార్గదర్శనం",
    },
    title: {
      en: "Fertilizers & Nutrients",
      te: "ఎరువులు మరియు పోషకాలు",
    },
    summary: {
      en: "Balance farmyard manure, green manure, and split fertilizer timing to feed crops safely.",
      te: "పశువుల ఎరువు, పచ్చిరొట్ట మరియు దశలవారీ ఎరువుల వాడకంతో పంటకు సరైన పోషకాలు అందించండి.",
    },
    sampleQuestions: {
      en: [
        "Why are the lower leaves of my maize crop turning yellow?",
        "How should farmyard manure and basal fertilizers be combined before sowing?",
        "When is the right stage to apply top-dressing nitrogen to paddy?",
      ],
      te: [
        "మొక్కజొన్నలో కింది ఆకులు పసుపు రంగులోకి ఎందుకు మారుతున్నాయి?",
        "విత్తే ముందు పశువుల ఎరువు మరియు ప్రాథమిక ఎరువులను ఎలా వేయాలి?",
        "వరికి పైపాటు ఎరువు వేయడానికి సరైన దశ ఏది?",
      ],
    },
  },
  {
    id: "General Farming",
    imageAlt: {
      en: "Seasonal care and post-harvest guidance",
      te: "సీజన్ వారీ జాగ్రత్తలు మరియు కోత తర్వాత నిల్వ",
    },
    title: {
      en: "General Farming",
      te: "సాధారణ వ్యవసాయం",
    },
    summary: {
      en: "Plan weed control, weather precautions, harvest readiness, and safe grain storage.",
      te: "కలుపు నివారణ, వాతావరణ జాగ్రత్తలు, కోత సమయం మరియు ధాన్యం నిల్వపై సూచనలు పొందండి.",
    },
    sampleQuestions: {
      en: [
        "How can I protect young vegetable seedlings during sudden heavy rain?",
        "What are simple ways to reduce weeds without overusing herbicides?",
        "How should harvested pulses be dried and stored to avoid storage insects?",
      ],
      te: [
        "అకస్మాత్తుగా భారీ వర్షం పడితే లేత కూరగాయల నారును ఎలా కాపాడుకోవాలి?",
        "కలుపు మందులు ఎక్కువగా వాడకుండా కలుపును తగ్గించే సులభమైన మార్గాలు ఏమిటి?",
        "కోసిన పప్పుధాన్యాలకు పురుగు పట్టకుండా ఎలా ఆరబెట్టి నిల్వ చేయాలి?",
      ],
    },
  },
];

export const QUICK_STARTER_PROMPTS: Record<
  LanguageCode,
  Array<{ topic: FarmingTopic; question: string }>
> = {
  en: [
    {
      topic: "Crop Selection",
      question: "Which crops grow well in red soil with limited water?",
    },
    {
      topic: "Soil Preparation",
      question: "How should I prepare my field before sowing chili?",
    },
    {
      topic: "Irrigation",
      question: "How often should I water tomatoes during flowering?",
    },
    {
      topic: "Fertilizers",
      question: "Why are lower leaves turning yellow in my paddy crop?",
    },
    {
      topic: "Pest Management",
      question: "Chili leaves are curling—what pests should I check for?",
    },
    {
      topic: "General Farming",
      question: "How can I safely store harvested grains without pests?",
    },
  ],
  te: [
    {
      topic: "Crop Selection",
      question: "తక్కువ నీరు ఉన్న ఎర్ర నేలలో ఏ పంటలు బాగా పెరుగుతాయి?",
    },
    {
      topic: "Soil Preparation",
      question: "మిరప నాటే ముందు పొలాన్ని ఎలా సిద్ధం చేయాలి?",
    },
    {
      topic: "Irrigation",
      question: "టమాటా పూత దశలో ఎన్ని రోజులకు ఒకసారి నీరు పెట్టాలి?",
    },
    {
      topic: "Fertilizers",
      question: "వరి పంటలో కింది ఆకులు పసుపుగా ఎందుకు మారుతున్నాయి?",
    },
    {
      topic: "Pest Management",
      question: "మిరప ఆకులు ముడుచుకుంటున్నాయి—ఏ పురుగులను పరిశీలించాలి?",
    },
    {
      topic: "General Farming",
      question: "కోసిన ధాన్యాన్ని పురుగు పట్టకుండా ఎలా నిల్వ చేయాలి?",
    },
  ],
};
