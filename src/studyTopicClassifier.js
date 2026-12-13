/**
 * Monthly Study PDF Topic & Sub-Topic Rule Classifier
 *
 * Maps each parsed study article (blue headline + body + Exam Hints) into the
 * official AffairsCloud Monthly Study PDF hierarchy (22 main topics, 19 sub-topics)
 * matching Current Affairs English Study PDF - November 2026.
 *
 * Returns { topic, subtopic, confidence: 'high'|'medium'|'review', reason }
 * so the Review/Confirm UI can pre-fill every row and highlight ambiguous items.
 */

const STUDY_TAXONOMY = [
  {
    topic: 'NATIONAL AFFAIRS',
    subtopics: [
      'CABINET APPROVALS',
      'PARLIAMENT NEWS',
      'FESTIVAL',
      'LAUNCHES & INAUGURATION',
      'OTHER NATIONAL NEWS'
    ]
  },
  { topic: 'STATE NEWS', subtopics: [] },
  { topic: 'GOVT SCHEMES', subtopics: [] },
  { topic: 'INTERNATIONAL AFFAIRS', subtopics: [] },
  {
    topic: 'VISITS',
    subtopics: ['VISIT TO INDIA', 'FOREIGN VISITS']
  },
  {
    topic: 'BANKING AND FINANCE',
    subtopics: [
      'RBI IN NEWS',
      'SEBI',
      'LOANS ISSUED BY BANKS',
      'AGREEMENTS & MoUs SIGNED',
      'OTHER BANKING NEWS',
      'FINANCE NEWS'
    ]
  },
  { topic: 'ECONOMY AND BUSINESS', subtopics: [] },
  { topic: "MoU's AND AGREEMENTS", subtopics: [] },
  { topic: 'COMMITTEE AND MEETING', subtopics: [] },
  { topic: 'SUMMITS, CONFERENCES', subtopics: [] },
  {
    topic: 'INDEX',
    subtopics: ['RANKING', 'REPORTS']
  },
  { topic: 'APPOINTMENTS AND RESIGNATIONS', subtopics: [] },
  { topic: 'AWARDS AND RECOGNITIONS', subtopics: [] },
  { topic: 'ACQUISITION AND MERGERS', subtopics: [] },
  { topic: 'SCIENCE AND TECHNOLOGY', subtopics: [] },
  {
    topic: 'DEFENCE',
    subtopics: [
      'EXERCISE',
      'TESTING',
      'DEALS & MoU’s',
      'ARMY, NAVY & AIR FORCE NEWS'
    ]
  },
  { topic: 'SPORTS', subtopics: [] },
  { topic: 'OBITUARY', subtopics: [] },
  { topic: 'BOOKS AND AUTHORS', subtopics: [] },
  { topic: 'IMPORTANT DAYS', subtopics: [] },
  { topic: 'APP & WEB PORTAL', subtopics: [] },
  { topic: 'ENVIRONMENT', subtopics: [] }
];

const STUDY_SECTION_ORDER = STUDY_TAXONOMY.map(t => t.topic);

const SUBTOPICS_BY_TOPIC = Object.fromEntries(
  STUDY_TAXONOMY.map(t => [t.topic, t.subtopics])
);

const INDIAN_STATES_RE = /\b(Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chhattisgarh|Goa|Gujarat|Haryana|Himachal Pradesh|Jharkhand|Karnataka|Kerala|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal|Jammu\s*(?:&|and)\s*Kashmir|J&K|Ladakh|Puducherry|Chandigarh)\b/i;

function getHeadlineFromItem(item) {
  const raw = String(item && (item.headline || item.explanation || '')).split('\n')[0] || '';
  return raw.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

function getExamHintsText(explanation) {
  const lines = String(explanation || '').split('\n');
  const idx = lines.findIndex(l => /^exam hints?:?$/i.test(l.replace(/\*\*/g, '').trim()));
  if (idx === -1) return '';
  return lines.slice(idx + 1, idx + 12).join(' ');
}

function getStudyOrderIndex(topic) {
  const idx = STUDY_SECTION_ORDER.indexOf(topic);
  return idx !== -1 ? idx : 999;
}

function getSubtopicOrderIndex(topic, subtopic) {
  const list = SUBTOPICS_BY_TOPIC[topic];
  if (!list || list.length === 0) return 999;
  const idx = list.indexOf(subtopic);
  return idx !== -1 ? idx : 999;
}

function classifyNationalSubtopic(headline, hints, full) {
  if (/\b(?:union\s+)?cabinet\b.*\b(?:approv|clear|nod|sanction)\w*/i.test(headline) ||
      /\bapprov\w*\b.*\b(?:cabinet|ccea)\b/i.test(headline) ||
      /\bcabinet approval\b/i.test(hints)) {
    return { subtopic: 'CABINET APPROVALS', confidence: 'high', reason: 'Cabinet approval keyword' };
  }
  if (/\b(?:parliament|lok sabha|rajya sabha|winter session|budget session|monsoon session|amendment bill)\b/i.test(headline)) {
    return { subtopic: 'PARLIAMENT NEWS', confidence: 'high', reason: 'Parliament keyword' };
  }
  if (/\b(?:festival|mahotsav|utsav|mela|fair|carnival|hornbill|pongal|baisakhi|diwali)\b/i.test(headline)) {
    return { subtopic: 'FESTIVAL', confidence: 'high', reason: 'Festival keyword' };
  }
  if (/\b(?:launch(?:es|ed)?|inaugurat(?:es|ed|ion)?|unveil(?:s|ed)?|flag(?:s|ged)?\s*off|dedicat(?:es|ed)\s+to\s+the\s+nation|lays?\s+foundation\s+stone|releases?\s+(?:a\s+)?(?:portal|platform|framework|campaign|initiative))\b/i.test(headline)) {
    return { subtopic: 'LAUNCHES & INAUGURATION', confidence: 'medium', reason: 'Launch/inauguration verb in headline' };
  }
  return { subtopic: 'OTHER NATIONAL NEWS', confidence: 'review', reason: 'Default National sub-topic (please confirm)' };
}

function classifyBankingSubtopic(headline, hints, full) {
  const h = `${headline} ${hints}`;
  if (/\b(?:sebi|securities and exchange board of india)\b/i.test(headline) ||
      /\b(?:sebi|securities and exchange board)\b/i.test(hints.slice(0, 200))) {
    return { subtopic: 'SEBI', confidence: 'high', reason: 'SEBI in headline/hints' };
  }
  if (/\b(?:rbi|reserve bank of india)\b/i.test(headline) ||
      /\b(?:rbi|reserve bank of india)\b/i.test(hints.slice(0, 200))) {
    return { subtopic: 'RBI IN NEWS', confidence: 'high', reason: 'RBI in headline/hints' };
  }
  if (/\b(?:loan|credit line|loc|sanctions?\s+(?:usd|rs|\$|₹)|approves?\s+(?:usd|rs|\$|₹).*?(?:loan|financing|funding)|lends?|debt financing|tranche)\b/i.test(headline) &&
      /\b(?:adb|world bank|ibrd|aiib|ndb|eib|jica|kfw|exim|sbi|hdfc|icici|nabard|sidbi|bank|ifc|imf)\b/i.test(h)) {
    return { subtopic: 'LOANS ISSUED BY BANKS', confidence: 'high', reason: 'Bank/MFI loan or credit line' };
  }
  if (/\b(?:mou|mous|agreement|pact|partners?\s+with|ties?\s+up\s+with|collaborat(?:es?|ion)\s+with|signs?\s+with)\b/i.test(headline)) {
    return { subtopic: 'AGREEMENTS & MoUs SIGNED', confidence: 'high', reason: 'Banking MoU/agreement keyword' };
  }
  if (/\b(?:gdp|inflation|cpi|wpi|fiscal|tax|gst|customs|irdai|pfrda|nbfc|mutual fund|ipo|bond|bonds|equity|forex|remittance|insurance|pension|subsidy|revenue|finmin|finance ministry|mof|stock|nifty|sensex|credit rating|economy)\b/i.test(headline)) {
    return { subtopic: 'FINANCE NEWS', confidence: 'medium', reason: 'Finance/markets keyword' };
  }
  return { subtopic: 'OTHER BANKING NEWS', confidence: 'review', reason: 'Default Banking sub-topic (please confirm)' };
}

function classifyIndexSubtopic(headline, hints) {
  if (/\b(?:rank(?:s|ed|ing)?|index|topped|top\s+\d+|best\s+countries|global\s+\w+\s+index|list\s+of)\b/i.test(headline) &&
      !/\breport\b/i.test(headline)) {
    return { subtopic: 'RANKING', confidence: 'high', reason: 'Ranking/Index keyword' };
  }
  if (/\b(?:report|estimates?|outlook|survey|projections?|data|tracker|study|bulletin|accounts?)\b/i.test(headline)) {
    return { subtopic: 'REPORTS', confidence: 'high', reason: 'Report/survey keyword' };
  }
  if (/\brank(?:s|ed|ing)?\b/i.test(hints)) {
    return { subtopic: 'RANKING', confidence: 'medium', reason: 'Ranking keyword in hints' };
  }
  return { subtopic: 'REPORTS', confidence: 'review', reason: 'Index vs Report ambiguous (please confirm)' };
}

function classifyDefenceSubtopic(headline, hints) {
  if (/\b(?:exercise|ex[- ]|joint\s+(?:military|naval|air|army)\s+exercise|bilateral\s+exercise|multilateral\s+exercise|wargame|naval drill)\b/i.test(headline)) {
    return { subtopic: 'EXERCISE', confidence: 'high', reason: 'Defence exercise keyword' };
  }
  if (/\b(?:test(?:s|ed|-fires?|-launches?)?|flight\s*trial|trial|maiden\s+flight|fires?\s+(?:missile|torpedo|rocket)|demonstrat(?:es|ed)\s+missile)\b/i.test(headline)) {
    return { subtopic: 'TESTING', confidence: 'high', reason: 'Defence test/trial keyword' };
  }
  if (/\b(?:mou|deal|contract|signs?\s+contract|acquir(?:es|ed)|procure(?:s|ment|d)|orders?\s+worth|pact)\b/i.test(headline)) {
    return { subtopic: 'DEALS & MoU’s', confidence: 'high', reason: 'Defence deal/contract keyword' };
  }
  return { subtopic: 'ARMY, NAVY & AIR FORCE NEWS', confidence: 'medium', reason: 'General armed forces news' };
}

function classifyVisitSubtopic(headline, hints) {
  if (/\b(?:visits?\s+india|arrives?\s+in\s+(?:india|new delhi|mumbai)|india\s+visit|state\s+visit\s+to\s+india|to\s+visit\s+india)\b/i.test(headline)) {
    return { subtopic: 'VISIT TO INDIA', confidence: 'high', reason: 'Visit to India keyword' };
  }
  if (/\b(?:visits?\s+(?!india\b)[A-Z][a-z]+|foreign\s+visit|concludes?\s+visit\s+to|arrives?\s+in\s+(?!india\b|new delhi\b|mumbai\b))/i.test(headline)) {
    return { subtopic: 'FOREIGN VISITS', confidence: 'medium', reason: 'Foreign visit pattern' };
  }
  return { subtopic: 'FOREIGN VISITS', confidence: 'review', reason: 'Visit direction ambiguous (please confirm)' };
}

/**
 * Classify a single study article into { topic, subtopic, confidence, reason }.
 */
function classifyStudyItem(item) {
  const headline = getHeadlineFromItem(item);
  const hints = getExamHintsText(item.explanation || '');
  const full = `${headline} ${hints}`;
  const origSec = String(item.section || 'NATIONAL AFFAIRS').toUpperCase().trim();

  // Direct high-confidence fixed sections from source document
  if (/APPOINTMENT|RESIGNATION/.test(origSec)) {
    return { topic: 'APPOINTMENTS AND RESIGNATIONS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/AWARD|RECOGNITION/.test(origSec)) {
    return { topic: 'AWARDS AND RECOGNITIONS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/OBITUARY|DEMISE|PASSED AWAY/.test(origSec)) {
    return { topic: 'OBITUARY', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/BOOK|AUTHOR/.test(origSec)) {
    return { topic: 'BOOKS AND AUTHORS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/IMPORTANT DAY|WEEK|YEAR/.test(origSec)) {
    return { topic: 'IMPORTANT DAYS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/SPORT/.test(origSec)) {
    return { topic: 'SPORTS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/ENVIRONMENT/.test(origSec)) {
    return { topic: 'ENVIRONMENT', subtopic: '', confidence: 'high', reason: 'Source section' };
  }
  if (/ACQUISITION|MERGER/.test(origSec)) {
    return { topic: 'ACQUISITION AND MERGERS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }

  // Re-route specific monthly topics that often sit inside National/International/S&T in daily Toppers CA
  // 1. Defence
  if (/DEFEN[CS]E/.test(origSec) ||
      /\b(?:drdo|indian army|indian navy|indian air force|iaf|indian coast guard|icg|ins\s+[a-z]|missile|submarine|fighter jet|frigate|corvette|destroyer|hal\s|bel\s|beml|mazagon|cochin shipyard|brahmos|agni|prithvi|akash|pinaka|tejas|rafale|joint\s+(?:military|naval|air)\s+exercise)\b/i.test(headline)) {
    const sub = classifyDefenceSubtopic(headline, hints);
    return { topic: 'DEFENCE', ...sub };
  }

  // 2. Visits
  if (/\bVISITS?\b/.test(origSec) ||
      /\b(?:state\s+visit|official\s+visit|bilateral\s+visit|visits?\s+india|concludes?\s+(?:\d+-day\s+)?visit\s+to|pm\s+modi(?:'s)?\s+(?:\d+-day\s+)?visit)\b/i.test(headline)) {
    const sub = classifyVisitSubtopic(headline, hints);
    return { topic: 'VISITS', ...sub };
  }

  // 3. Apps & Web Portal
  if (/APP.*PORTAL|WEB PORTAL/.test(origSec) ||
      /\b(?:mobile app|web portal|launches?\s+(?:an?\s+)?app|launches?\s+(?:an?\s+)?portal|digital portal)\b/i.test(headline)) {
    return { topic: 'APP & WEB PORTAL', subtopic: '', confidence: 'medium', reason: 'App/Web Portal keyword' };
  }

  // 4. Govt Schemes
  if (/SCHEME/.test(origSec) ||
      /\b(?:yojana|scheme|abhiyan|mission\s+launched|pm-[a-z]+|pradhan mantri\s+[a-z]+)\b/i.test(headline)) {
    if (!/\b(?:committee|summit|mou|agreement)\b/i.test(headline)) {
      return { topic: 'GOVT SCHEMES', subtopic: '', confidence: 'medium', reason: 'Govt scheme keyword' };
    }
  }

  // 5. Index / Ranking / Reports
  if (/INDEX|RANKING|REPORT/.test(origSec) ||
      /\b(?:index\s+\d{4}|ranked\s+\d+|topped\s+|releases?\s+report|global\s+\w+\s+(?:index|report)|annual\s+report|world\s+\w+\s+report|estimates?\s+for\s+india)\b/i.test(headline)) {
    const sub = classifyIndexSubtopic(headline, hints);
    return { topic: 'INDEX', ...sub };
  }

  // 6. Summits & Conferences
  if (/SUMMIT|CONFERENCE/.test(origSec) ||
      /\b(?:summit|conclave|conference|forum|symposium|congress|expo\s+\d{4}|convention|g20|g7|brics|sco|asean|cop\d+|un\s+climate)\b/i.test(headline)) {
    return { topic: 'SUMMITS, CONFERENCES', subtopic: '', confidence: 'high', reason: 'Summit/conference keyword' };
  }

  // 7. Committees & Meetings
  if (/COMMITTEE|MEETING/.test(origSec) ||
      /\b(?:committee|panel\s+(?:formed|constituted|headed)|task\s*force|working\s+group|board\s+meeting|ministerial\s+meeting|high-level\s+meeting|jwg)\b/i.test(headline)) {
    return { topic: 'COMMITTEE AND MEETING', subtopic: '', confidence: 'high', reason: 'Committee/meeting keyword' };
  }

  // 8. Banking & Finance
  if (/BANKING|FINANCE/.test(origSec)) {
    const sub = classifyBankingSubtopic(headline, hints, full);
    return { topic: 'BANKING AND FINANCE', ...sub };
  }

  // 9. MoUs & Agreements (non-banking, non-defence)
  if (/MOU|AGREEMENT/.test(origSec) ||
      /\b(?:mou|mous|signs?\s+(?:an?\s+)?(?:agreement|pact|mou|treaty|contract)|memorandum of understanding|letter of intent|loi)\b/i.test(headline)) {
    return { topic: "MoU's AND AGREEMENTS", subtopic: '', confidence: 'high', reason: 'MoU/agreement keyword' };
  }

  // 10. Economy & Business
  if (/ECONOMY|BUSINESS/.test(origSec)) {
    return { topic: 'ECONOMY AND BUSINESS', subtopic: '', confidence: 'high', reason: 'Source section' };
  }

  // 11. Science & Technology
  if (/SCIENCE|TECH/.test(origSec)) {
    return { topic: 'SCIENCE AND TECHNOLOGY', subtopic: '', confidence: 'high', reason: 'Source section' };
  }

  // 12. International Affairs
  if (/INTERNATIONAL/.test(origSec)) {
    return { topic: 'INTERNATIONAL AFFAIRS', subtopic: '', confidence: 'medium', reason: 'Source section' };
  }

  // 13. State News (headline starts with or focuses on a specific state govt/CM)
  if (/STATE/.test(origSec) ||
      /^(?:CM|Chief Minister|Governor)\s+/i.test(headline) ||
      new RegExp(`^(${INDIAN_STATES_RE.source})(?:\\s+(?:Govt|Government|CM|State|Cabinet|Police|Assembly|High Court))?\\b`, 'i').test(headline)) {
    return { topic: 'STATE NEWS', subtopic: '', confidence: 'medium', reason: 'State government/CM focus' };
  }

  // 14. National Affairs (with sub-topic classification)
  const sub = classifyNationalSubtopic(headline, hints, full);
  return { topic: 'NATIONAL AFFAIRS', ...sub };
}

module.exports = {
  STUDY_TAXONOMY,
  STUDY_SECTION_ORDER,
  SUBTOPICS_BY_TOPIC,
  getHeadlineFromItem,
  getStudyOrderIndex,
  getSubtopicOrderIndex,
  classifyStudyItem
};
