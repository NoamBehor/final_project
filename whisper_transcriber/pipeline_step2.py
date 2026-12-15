import os

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DEFAULT_DICT_PATH = os.path.join(BASE_DIR, "he_50k.txt")

HEBREW_PREFIXES = ('ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ')
ENTITY_TAGS = {'PERSON', 'PER', 'ORG', 'LOC', 'GPE', 'FAC', 'NORP'}
ENTITY_CUE_WORDS = {'מדינת', 'עיר', 'קיבוץ', 'מושב', 'נמל', 'אזור', 'כפר'}

_stanza_nlp = None
_stanza_unavailable = False


def _get_stanza_nlp():
    global _stanza_nlp, _stanza_unavailable
    if _stanza_unavailable:
        return None
    if _stanza_nlp is None:
        import stanza
        for processors in ('tokenize,mwt,pos,ner', 'tokenize,ner', 'tokenize,mwt,pos'):
            try:
                _stanza_nlp = stanza.Pipeline(
                    lang='he',
                    processors=processors,
                    use_gpu=False,
                    verbose=False,
                )
                print(f"[Stanza] Loaded Hebrew morphological & NER pipeline: {processors}")
                break
            except Exception:
                continue
        if _stanza_nlp is None:
            _stanza_unavailable = True
    return _stanza_nlp


def clean_punctuation(word: str) -> str:
    return ''.join(char for char in word if char.isalpha())


def is_known_hebrew_word(clean_word: str, vocab: set[str]) -> bool:
    if clean_word in vocab:
        return True
    if len(clean_word) > 3 and clean_word[0] in HEBREW_PREFIXES:
        if clean_word[1:] in vocab:
            return True
    if len(clean_word) > 4 and clean_word[0] in HEBREW_PREFIXES and clean_word[1] in HEBREW_PREFIXES:
        if clean_word[2:] in vocab:
            return True
    return False


def _extract_protected_words(sentence: str, vocab: set[str]) -> set[str]:
    protected = set()
    if not sentence.strip():
        return protected

    raw_tokens = sentence.split()
    normalized_tokens = []
    for i, tok in enumerate(raw_tokens):
        clean = clean_punctuation(tok)
        if i > 0 and clean_punctuation(raw_tokens[i - 1]) in ENTITY_CUE_WORDS and clean:
            protected.add(clean)
            if len(clean) > 3 and clean[0] in HEBREW_PREFIXES:
                protected.add(clean[1:])

        if len(clean) > 3 and clean[0] in HEBREW_PREFIXES and not is_known_hebrew_word(clean, vocab):
            normalized_tokens.append(clean[1:])
        else:
            normalized_tokens.append(tok)

    nlp = _get_stanza_nlp()
    if nlp is None:
        return protected

    normalized_sentence = " ".join(normalized_tokens)
    for text_variant in {sentence, normalized_sentence}:
        doc = nlp(text_variant)
        for ent in getattr(doc, 'ents', []):
            if ent.type in ENTITY_TAGS:
                for token in ent.text.split():
                    clean = clean_punctuation(token)
                    if clean:
                        protected.add(clean)
                        if len(clean) > 3 and clean[0] in HEBREW_PREFIXES:
                            protected.add(clean[1:])

        for sent in getattr(doc, 'sentences', []):
            for word in getattr(sent, 'words', []):
                if getattr(word, 'upos', None) == 'PROPN':
                    clean = clean_punctuation(word.text)
                    if clean and len(clean) > 2:
                        protected.add(clean)
                        if len(clean) > 3 and clean[0] in HEBREW_PREFIXES:
                            protected.add(clean[1:])

    return protected


def _load_core_vocab(filepath=DEFAULT_DICT_PATH, max_words=35000):
    vocab = set()
    if not os.path.exists(filepath):
        return vocab
    with open(filepath, 'r', encoding='utf-8') as f:
        for line in f:
            parts = line.strip().split()
            if parts:
                vocab.add(parts[0])
            if len(vocab) >= max_words:
                break
    return vocab


VALID_HEBREW_WORDS = _load_core_vocab()


def analyze_spans(step1_json_data, bert_masker=None, valid_words=None):
    """
    4-Tier Confidence Triage:
      Tier 1 (> 0.90): Fast-pass (auto-accept, zero NLP overhead).
      Tier 2 (0.80 - 0.90): Quick lexical + Stanza check; only OOV non-entities proceed to full NLP.
      Tier 3 (0.55 - 0.80): Full Stanza NER + AlephBERT MLM context correction.
      Tier 4 (< 0.55): Direct human review snippet (skip AlephBERT to avoid hallucinations).
    """
    suspicious_words = []
    vocab = valid_words if valid_words is not None else VALID_HEBREW_WORDS

    for segment in step1_json_data:
        words = segment.get("words", [])
        needs_nlp_scan = False
        for w in words:
            clean = clean_punctuation(w["word"])
            if not clean:
                continue
            prob = w["probability"]
            if prob < 0.80:
                needs_nlp_scan = True
                break
            if 0.80 <= prob <= 0.90 and not is_known_hebrew_word(clean, vocab):
                needs_nlp_scan = True
                break

        if not needs_nlp_scan:
            continue

        protected_entities = _extract_protected_words(segment["text"], vocab)
        if protected_entities:
            print(f"  [Stanza Guard] Protected entities: {protected_entities}")

        for word_data in words:
            original_word = word_data["word"]
            clean_word = clean_punctuation(original_word)
            acoustic_prob = word_data["probability"]

            if not clean_word or acoustic_prob > 0.90:
                continue

            if acoustic_prob < 0.55:
                suspicious_words.append({
                    "word": original_word,
                    "tier": "DIRECT_REVIEW",
                    "reason": f"Very Low Acoustic Confidence ({acoustic_prob:.2f} < 0.55)",
                    "is_known_word": is_known_hebrew_word(clean_word, vocab),
                    "score": round(acoustic_prob, 2)
                })
                continue

            stripped_one = clean_word[1:] if (len(clean_word) > 3 and clean_word[0] in HEBREW_PREFIXES) else ""
            if clean_word in protected_entities or (stripped_one and stripped_one in protected_entities):
                continue

            known_word = is_known_hebrew_word(clean_word, vocab)

            if 0.80 <= acoustic_prob <= 0.90:
                if known_word:
                    continue
                suspicious_words.append({
                    "word": original_word,
                    "tier": "FULL_NLP",
                    "reason": f"Mid-High Confidence OOV ({acoustic_prob:.2f})",
                    "is_known_word": False,
                    "score": round(acoustic_prob, 2)
                })
                continue

            if len(clean_word) > 2:
                suspicious_words.append({
                    "word": original_word,
                    "tier": "FULL_NLP",
                    "reason": "Lexical OOV (0.55-0.80)" if not known_word else "Acoustic Low Confidence (0.55-0.80)",
                    "is_known_word": known_word,
                    "score": round(acoustic_prob, 2)
                })

    return suspicious_words
