// constants/bypassKeywords.js
export const BYPASS_KEYWORDS = [
  // Betalingsmetoder
  'mobilepay', 'mobile pay', ' mp ',
  'bankoverførsel', 'bank overførsel',
  'kontonummer', 'konto nr', 'kontonr',
  'swipp', 'swipe',
  'cash', 'kontant', 'kontanter',

  // Fakturering
  'faktura', 'send faktura', 'sender faktura',

  // Direkte omgåelse
  'gå udenom', 'uden om appen', 'uden om dinghy',
  'uden om platformen', 'ikke via appen',

  // Ekstern betaling
  'betal mig direkte', 'betal direkte',
  'send pengene', 'overfør pengene',

  // Kontaktflytning
  'mit nummer er', 'ring til mig',
  'skriv til mig på', 'kontakt mig på',
];

// Returnerer true hvis beskeden indeholder et bypass-keyword
export const containsBypassKeyword = (message) => {
  const lower = message.toLowerCase();
  return BYPASS_KEYWORDS.some((keyword) => lower.includes(keyword));
};

// Returnerer de matchede keywords (til logging)
export const getMatchedKeywords = (message) => {
  const lower = message.toLowerCase();
  return BYPASS_KEYWORDS.filter((keyword) => lower.includes(keyword));
};
